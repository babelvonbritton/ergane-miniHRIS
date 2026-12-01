import NextAuth, { type DefaultSession } from "next-auth";
import type { JWT } from "next-auth/jwt";
import Google from "next-auth/providers/google";
import type { Role } from "@/generated/client";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { acceptInvitation } from "@/lib/invitations";
import { checkRegistration } from "@/lib/registration";

const prisma = createPrismaClient();
const users = new PrismaUserRepository(prisma);
const invitations = new PrismaInvitationRepository(prisma);
const employees = new PrismaEmployeeRepository(prisma);

export type { Role };

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      companyId: string | null;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    companyId?: string | null;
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
        let dbUser = await users.findByEmail(user.email);
        if (!dbUser) {
          // First sign-in of an invited person: create their User
          // row from the invitation (and link their employee record
          // by email). After this, findByEmail finds them, so the
          // creation runs exactly once.
          dbUser = await acceptInvitation(
            { users, invitations, employees },
            user.email,
            user.name ?? undefined,
          );
        }
        if (dbUser) {
          token.id = dbUser.id;
          token.role = dbUser.role;
          token.companyId = dbUser.companyId;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token.id) session.user.id = token.id;
      if (token.role) session.user.role = token.role;
      session.user.companyId = token.companyId ?? null;
      return session;
    },
  },
});
