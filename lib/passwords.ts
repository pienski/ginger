import bcrypt from "bcryptjs";

export const MIN_PASSWORD_LENGTH = 10;
// bcrypt silently ignores everything after 72 bytes.
const MAX_PASSWORD_BYTES = 72;

const BCRYPT_COST = 12;

/** Returns the problem to show to the user, or null if the password is acceptable. */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    return "Password is too long";
  }
  return null;
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_COST);
}

// Compared against when no user matches, so response times don't reveal which emails exist.
let dummyHash: Promise<string> | undefined;

export async function verifyPassword(password: string, passwordHash: string | undefined) {
  dummyHash ??= hashPassword("no such user");
  const matches = await bcrypt.compare(password, passwordHash ?? (await dummyHash));
  return passwordHash !== undefined && matches;
}
