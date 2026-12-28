import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { eq } from "drizzle-orm";
import { AccountError, checkPassword, setPassword } from "@/lib/accounts";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { users, families } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/passwords";
import { allowPasswordCheck, passwordCheckSucceeded } from "@/lib/rate-limit";

async function checkCurrentPassword(userId: string, currentPassword: unknown) {
  if (!(await allowPasswordCheck(userId))) {
    throw new AccountError("Too many attempts. Try again in 15 minutes.");
  }
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (
    typeof currentPassword !== "string" ||
    !(await verifyPassword(currentPassword, user?.passwordHash))
  ) {
    throw new AccountError("Current password is incorrect");
  }
  await passwordCheckSucceeded(userId);
}

export async function PUT(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { name, appName, familyName, password, currentPassword } = await request.json();

    if (!name || typeof name !== "string") {
      return NextResponse.json({ error: "Invalid name" }, { status: 400 });
    }

    if (!appName || typeof appName !== "string") {
      return NextResponse.json({ error: "Invalid app name" }, { status: 400 });
    }

    if (!familyName || typeof familyName !== "string") {
      return NextResponse.json({ error: "Invalid family name" }, { status: 400 });
    }

    if (password) {
      checkPassword(password);
      await checkCurrentPassword(session.user.id, currentPassword);
    }

    await db.transaction(async (tx) => {
      await tx.update(users)
        .set({ name, updated_at: new Date() })
        .where(eq(users.id, session.user.id));
      await tx.update(families)
        .set({ appName, name: familyName, updated_at: new Date() })
        .where(eq(families.id, session.user.familyId));
      // Ends all sessions, including this one: the form logs in again right after.
      if (password) await setPassword(session.user.id, password, tx);
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Settings update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
