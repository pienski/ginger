"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";

// The session comes from the server, so the header is part of the first render
// instead of appearing after a request to /api/auth/session.
export function Providers({
  session,
  children,
}: {
  session: Session | null;
  children: React.ReactNode;
}) {
  return <SessionProvider session={session}>{children}</SessionProvider>;
}
