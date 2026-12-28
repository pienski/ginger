import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { invitations, passwordResets, users } from "@/lib/db/schema";
import { hashPassword, passwordProblem } from "@/lib/passwords";
import { clearLoginAttempts } from "@/lib/rate-limit";
import { hashToken } from "@/lib/tokens";

/** A problem whose message is meant for the user. */
export class AccountError extends Error {}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// lower(): accounts created before emails were normalised may contain capitals.
const emailMatches = (email: string) => eq(sql`lower(${users.email})`, normalizeEmail(email));

export function findUserByEmail(email: string) {
  return db.query.users.findFirst({ where: emailMatches(email) });
}

export function checkPassword(password: unknown): string {
  const problem = passwordProblem(password);
  if (problem) throw new AccountError(problem);
  return password as string;
}

const newUserSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address")),
});

type NewUser = {
  name: unknown;
  email: unknown;
  password: unknown;
  familyId: string;
  invitationId?: string;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function createUser(input: NewUser, tx: typeof db | Transaction = db) {
  const parsed = newUserSchema.safeParse(input);
  if (!parsed.success) throw new AccountError(parsed.error.issues[0].message);
  const passwordHash = await hashPassword(checkPassword(input.password));

  const existing = await tx.query.users.findFirst({ where: emailMatches(parsed.data.email) });
  // The unique constraint covers two people registering the same email at once.
  const [user] = existing
    ? []
    : await tx
        .insert(users)
        .values({
          ...parsed.data,
          passwordHash,
          familyId: input.familyId,
          invitationId: input.invitationId,
        })
        .onConflictDoNothing({ target: users.email })
        .returning();
  if (!user) throw new AccountError("An account with this email already exists");
  return user;
}

const isActiveInvitation = (token: string) =>
  and(
    eq(invitations.tokenHash, hashToken(token)),
    isNull(invitations.revokedAt),
    gt(invitations.expiresAt, new Date())
  );

export function findActiveInvitation(token: string) {
  return db.query.invitations.findFirst({
    where: isActiveInvitation(token),
    with: { family: true },
  });
}

/** The family always comes from the invitation, never from the person registering. */
export async function registerWithInvitation(
  token: string,
  input: Pick<NewUser, "name" | "email" | "password">
) {
  return db.transaction(async (tx) => {
    // The lock makes a simultaneous revoke wait, or be seen here.
    const [invitation] = await tx
      .select()
      .from(invitations)
      .where(isActiveInvitation(token))
      .for("share");
    if (!invitation) throw new AccountError("This invitation is no longer valid");

    return createUser(
      {
        name: input.name,
        email: input.email,
        password: input.password,
        familyId: invitation.familyId,
        invitationId: invitation.id,
      },
      tx
    );
  });
}

const isActiveReset = (token: string) =>
  and(
    eq(passwordResets.tokenHash, hashToken(token)),
    gt(passwordResets.expiresAt, new Date())
  );

export async function isResetTokenActive(token: string) {
  return Boolean(await db.query.passwordResets.findFirst({ where: isActiveReset(token) }));
}

/** Changes the password and logs the user out everywhere. */
export async function setPassword(
  userId: string,
  password: unknown,
  tx: typeof db | Transaction = db
) {
  const passwordHash = await hashPassword(checkPassword(password));
  const [user] = await tx
    .update(users)
    .set({
      passwordHash,
      sessionVersion: sql`${users.sessionVersion} + 1`,
      updated_at: new Date(),
    })
    .where(eq(users.id, userId))
    .returning();
  // Links generated before this change must not be able to undo it.
  await tx.delete(passwordResets).where(eq(passwordResets.userId, userId));
  return user;
}

export async function resetPassword(token: string, password: unknown) {
  checkPassword(password); // before the link is used up
  const user = await db.transaction(async (tx) => {
    const [reset] = await tx
      .delete(passwordResets)
      .where(isActiveReset(token))
      .returning();
    if (!reset) throw new AccountError("This link is no longer valid");
    return setPassword(reset.userId, password, tx);
  });
  await clearLoginAttempts(normalizeEmail(user.email));
  return user;
}
