import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

// First line of defence only: pages, API routes and server actions still check the
// session themselves and scope their queries by family. This does not query the database,
// so it lets revoked sessions through; the session check (lib/auth.ts) rejects those.
export async function proxy(request: NextRequest) {
  // Requiring familyId forces sessions from before families existed to log in again.
  const token = await getToken({ req: request });
  if (token?.familyId) return NextResponse.next();

  const { pathname, search } = request.nextUrl;

  // Redirecting a fetch() would hand the client the login page as a "success".
  if (pathname.startsWith("/api/")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Protect everything by default, so new routes are covered automatically.
  // Exceptions: NextAuth endpoints, the login page, invitation and password reset links
  // (guarded by their token), Next.js internals and root-level static files (icons).
  matcher: ["/((?!api/auth/|api/register$|api/reset-password$|login$|invite/|reset/|_next/|[^/]+\\.(?:ico|png|svg|webp)$).*)"],
};
