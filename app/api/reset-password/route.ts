import { NextResponse } from "next/server";
import { AccountError, resetPassword } from "@/lib/accounts";

// Public: the reset token is the authorization.
export async function POST(request: Request) {
  try {
    const { token, password } = await request.json();
    const user = await resetPassword(String(token), password);
    return NextResponse.json({ email: user.email });
  } catch (error) {
    if (error instanceof AccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Password reset failed:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
