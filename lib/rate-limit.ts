import { eq, gt, like, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { loginAttempts } from "@/lib/db/schema";

const WINDOW_MS = 15 * 60 * 1000;

// Guessing from one place is stopped early. The looser limit per email alone catches
// distributed guessing without letting a stranger easily lock someone out.
const MAX_PER_EMAIL_AND_IP = 10;
const MAX_PER_EMAIL = 50;
const MAX_PER_IP = 50;
const MAX_PER_USER = 10;

const emailKey = (email: string) => `email:${email}`;
const emailAndIpKey = (email: string, ip: string) => `email-ip:${email}|${ip}`;
const userKey = (userId: string) => `user:${userId}`;

/** Counts an attempt and returns whether it is within the limit. */
async function countAttempt(key: string, max: number) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + WINDOW_MS);
  // One atomic statement, so parallel requests can't slip past the limit.
  const [row] = await db
    .insert(loginAttempts)
    .values({ key, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        count: sql`case when ${gt(loginAttempts.expiresAt, now)} then ${loginAttempts.count} + 1 else 1 end`,
        expiresAt: sql`case when ${gt(loginAttempts.expiresAt, now)} then ${loginAttempts.expiresAt} else excluded.expires_at end`,
      },
    })
    .returning({ count: loginAttempts.count });
  return row.count <= max;
}

export async function allowLogin(email: string, ip: string) {
  await db.delete(loginAttempts).where(lt(loginAttempts.expiresAt, new Date()));
  // In this order, attempts already blocked for one IP don't count towards the email's limit.
  return (
    (await countAttempt(`ip:${ip}`, MAX_PER_IP)) &&
    (await countAttempt(emailAndIpKey(email, ip), MAX_PER_EMAIL_AND_IP)) &&
    (await countAttempt(emailKey(email), MAX_PER_EMAIL))
  );
}

export async function loginSucceeded(email: string, ip: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, emailAndIpKey(email, ip)));
}

/** Lets a user who locked themselves out log in after a password reset. */
export async function clearLoginAttempts(email: string) {
  const prefix = emailAndIpKey(email, "").replace(/[\\%_]/g, "\\$&");
  await db
    .delete(loginAttempts)
    .where(or(eq(loginAttempts.key, emailKey(email)), like(loginAttempts.key, `${prefix}%`)));
}

/** For checking the current password of someone who is already logged in. */
export function allowPasswordCheck(userId: string) {
  return countAttempt(userKey(userId), MAX_PER_USER);
}

export async function passwordCheckSucceeded(userId: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, userKey(userId)));
}
