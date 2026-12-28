import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { AccountError } from "@/lib/accounts";
import { db } from "@/lib/db";
import {
  families,
  invitations,
  mealPlan,
  notes,
  passwordResets,
  recipes,
  users,
} from "@/lib/db/schema";
import { createToken } from "@/lib/tokens";

const HOUR_MS = 60 * 60 * 1000;
const INVITATION_LIFETIME_MS = 72 * HOUR_MS;
const RESET_LIFETIME_MS = 24 * HOUR_MS;

/** Wraps an admin API route: checks the session and turns known problems into messages. */
export async function adminRoute(handler: (adminId: string) => Promise<object | void>) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.user.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    return NextResponse.json((await handler(session.user.id)) ?? { success: true });
  } catch (error) {
    if (error instanceof AccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Admin action failed:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// --- Users ---

export function listUsers() {
  return db.query.users.findMany({
    columns: { id: true, name: true, email: true, familyId: true, isAdmin: true },
    with: { family: { columns: { name: true } } },
    orderBy: [users.name],
  });
}

export async function deleteUser(id: string) {
  // Recipes belong to the family and outlive their author, so detach them first.
  await db.transaction(async (tx) => {
    await tx.update(recipes).set({ createdByUserId: null }).where(eq(recipes.createdByUserId, id));
    const deleted = await tx.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    if (deleted.length === 0) throw new AccountError("User not found");
  });
}

export async function endSessions(userId: string) {
  const updated = await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId))
    .returning({ id: users.id });
  if (updated.length === 0) throw new AccountError("User not found");
}

export async function createResetLink(userId: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new AccountError("User not found");

  const { token, tokenHash } = createToken();
  await db.transaction(async (tx) => {
    // Only the newest link works.
    await tx.delete(passwordResets).where(eq(passwordResets.userId, userId));
    await tx.insert(passwordResets).values({
      tokenHash,
      userId,
      expiresAt: new Date(Date.now() + RESET_LIFETIME_MS),
    });
  });
  return { path: `/reset/${token}` };
}

// --- Families ---

export function listFamilies() {
  return db
    .select({ id: families.id, name: families.name, userCount: count(users.id) })
    .from(families)
    .leftJoin(users, eq(users.familyId, families.id))
    .groupBy(families.id)
    .orderBy(families.name);
}

function parseFamilyName(name: unknown) {
  if (typeof name !== "string" || !name.trim()) throw new AccountError("Enter a family name");
  if (name.trim().length > 100) throw new AccountError("Family name is too long");
  return name.trim();
}

export async function createFamily(name: unknown) {
  const [family] = await db
    .insert(families)
    .values({ name: parseFamilyName(name) })
    .returning({ id: families.id });
  return family;
}

export async function renameFamily(id: string, name: unknown) {
  const updated = await db
    .update(families)
    .set({ name: parseFamilyName(name), updated_at: new Date() })
    .where(eq(families.id, id))
    .returning({ id: families.id });
  if (updated.length === 0) throw new AccountError("Family not found");
}

/** Only empty families can be deleted; their invitations go with them. */
export async function deleteFamily(id: string) {
  const [userCount, recipeCount, noteCount, mealCount] = await Promise.all([
    db.$count(users, eq(users.familyId, id)),
    db.$count(recipes, eq(recipes.familyId, id)),
    db.$count(notes, eq(notes.familyId, id)),
    db.$count(mealPlan, eq(mealPlan.familyId, id)),
  ]);
  if (userCount > 0) throw new AccountError("This family still has users");
  if (recipeCount + noteCount + mealCount > 0) {
    throw new AccountError("This family still has recipes, notes or planned meals");
  }
  const deleted = await db.delete(families).where(eq(families.id, id)).returning();
  if (deleted.length === 0) throw new AccountError("Family not found");
}

// --- Invitations ---

export async function listInvitations() {
  const rows = await db.query.invitations.findMany({
    columns: { tokenHash: false, familyId: false },
    with: { family: { columns: { name: true } }, users: { columns: { name: true } } },
    orderBy: [desc(invitations.created_at)],
    limit: 30,
  });
  const now = new Date();
  return rows.map(({ id, label, expiresAt, revokedAt, family, users }) => ({
    id,
    label,
    expiresAt,
    status: revokedAt ? "revoked" : expiresAt <= now ? "expired" : "active",
    familyName: family.name,
    registered: users.map((user) => user.name),
  }));
}

export async function createInvitation(familyId: unknown, label: unknown) {
  const family =
    typeof familyId === "string" &&
    (await db.query.families.findFirst({ where: eq(families.id, familyId) }));
  if (!family) throw new AccountError("Choose a family");

  const { token, tokenHash } = createToken();
  await db.insert(invitations).values({
    tokenHash,
    familyId: family.id,
    label: typeof label === "string" ? label.trim().slice(0, 100) || null : null,
    expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS),
  });
  return { path: `/invite/${token}` };
}

export async function revokeInvitation(id: string) {
  await db
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(and(eq(invitations.id, id), isNull(invitations.revokedAt)));
}
