import { cache } from "react";
import { eq } from "drizzle-orm";
import type { NextAuthOptions, Session } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { findUserByEmail, normalizeEmail } from "@/lib/accounts";
import { verifyPassword } from "@/lib/passwords";
import { allowLogin, loginSucceeded } from "@/lib/rate-limit";

const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

// cache(): the layout, page and server actions of one render share a single query.
const getSessionUser = cache((id: string) =>
  db.query.users.findFirst({
    where: eq(users.id, id),
    columns: { passwordHash: false },
    with: { family: true },
  })
);

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) return null;

        const email = normalizeEmail(credentials.email);
        // Both headers are set by Vercel and can't be spoofed there.
        const ip =
          req.headers?.["x-real-ip"] ??
          req.headers?.["x-forwarded-for"]?.split(",")[0].trim() ??
          "unknown";

        if (!(await allowLogin(email, ip))) {
          console.warn("Auth: too many login attempts");
          throw new Error("TooManyAttempts"); // shown by the login page
        }

        const user = await findUserByEmail(email);
        if (!(await verifyPassword(credentials.password, user?.passwordHash)) || !user) return null;

        await loginSucceeded(email, ip);
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          familyId: user.familyId,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.familyId = user.familyId;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    // Runs on every session check. The cookie only identifies the user: everything else
    // comes from the database, so changes and revocations apply immediately.
    async session({ session, token }) {
      // NextAuth treats an empty session as "not logged in".
      const loggedOut = {} as Session;
      if (!token.sub) return loggedOut;

      let user;
      try {
        user = await getSessionUser(token.sub);
      } catch (error) {
        // Not rethrown: NextAuth would delete the cookie, turning a database hiccup
        // into a permanent logout.
        console.error("Auth: could not verify the session", error);
        return loggedOut;
      }
      if (!user || user.sessionVersion !== token.sessionVersion) return loggedOut;

      session.user = {
        id: user.id,
        email: user.email,
        name: user.name,
        familyId: user.familyId,
        familyName: user.family.name,
        appName: user.family.appName,
        isAdmin: user.isAdmin,
      };
      return session;
    },
  },
};
