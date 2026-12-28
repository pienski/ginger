import { NextResponse } from "next/server";
import { AccountError, registerWithInvitation } from "@/lib/accounts";

// Public: the invitation token is the authorization.
export async function POST(request: Request) {
  try {
    const { token, name, email, password } = await request.json();
    const user = await registerWithInvitation(String(token), { name, email, password });
    return NextResponse.json({ email: user.email });
  } catch (error) {
    if (error instanceof AccountError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Registration failed:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
