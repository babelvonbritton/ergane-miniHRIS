import NextAuth, { type DefaultSession } from "next-auth";
import type { JWT } from "next-auth/jwt";
import Google from "next-auth/providers/google";
import type { Role } from "@/generated/client";
import { logError } from "@/lib/error-log";
import { createOwnerPrismaClient } from "@/lib/prisma";
import { isUniqueConstraintError } from "@/lib/prisma-errors";
import {
  PrismaCompanyMembershipRepository,
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { acceptInvitation } from "@/lib/invitations";
import { checkRegistration } from "@/lib/registration";

// The owner connection: identity is established by email here,
// before any company is known, and the invitation check reads
// across companies. Everything after sign-in runs on the app
// connection under the request's company.
const prisma = createOwnerPrismaClient();
const users = new PrismaUserRepository(prisma);
const invitations = new PrismaInvitationRepository(prisma);

export type { Role };

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  // Sessions last 7 days of inactivity; refreshed when used after 24h.
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },
  pages: { signIn: "/login", error: "/not-registered" },
  callbacks: {
    async signIn({ user, profile }) {
      const profileEmail =
        profile && typeof profile.email === "string"
          ? profile.email
          : undefined;
      const email = user.email ?? profileEmail;
      if (!email) return false;
      return checkRegistration({ users, invitations }, email);
    },
    async jwt({ token, user }): Promise<JWT> {
      if (user?.email) {
        const email = user.email;
        let dbUser = await users.findByEmail(email);
        if (!dbUser) {
          // First sign-in of an invited person: create their User
          // row from the invitation (and link their employee record
          // by email), with the membership, in one transaction.
          // After this, findByEmail finds them, so the creation
          // runs exactly once; a concurrent first sign-in that
          // created the account first surfaces as a unique
          // violation, and the retry reads the row it made.
          try {
            dbUser = await prisma.$transaction(async (tx) => {
              const txUsers = new PrismaUserRepository(tx);
              const existing = await txUsers.findByEmail(email);
              if (existing) return existing;
              return acceptInvitation(
                {
                  users: txUsers,
                  invitations: new PrismaInvitationRepository(tx),
                  memberships: new PrismaCompanyMembershipRepository(tx),
                  employees: new PrismaEmployeeRepository(tx),
                },
                email,
                user.name ?? undefined,
              );
            });
          } catch (error) {
            if (!isUniqueConstraintError(error)) {
              // Sign-in runs before any company is known, so
              // there is nothing to scope a row to: the failure
              // is logged to the console only.
              await logError(null, { context: "auth.signIn", error });
              throw error;
            }
            dbUser = await users.findByEmail(email);
          }
        }
        if (dbUser) token.id = dbUser.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.id) session.user.id = token.id;
      return session;
    },
  },
});
