import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db, site } from "@/lib/db";
import { compare } from "bcryptjs";
import { limit } from "@/lib/security";
import { TOTP } from "otpauth";
import { z } from "zod";
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 28800 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, code: {} },
      async authorize(input) {
        const r = z
          .object({
            email: z.string().email().toLowerCase(),
            password: z.string().max(100),
            code: z.string().optional(),
          })
          .safeParse(input);
        if (!r.success) return null;
        const { email, password, code } = r.data;
        await limit("login:" + email, 10, 900);
        const user = await db.user.findUnique({
          where: { site_email: { site, email } },
        });
        if (
          !user?.active ||
          !user.password ||
          !(await compare(password, user.password))
        )
          return null;
        if (user.totp) {
          const otp = new TOTP({ secret: user.totp });
          if (!code || otp.validate({ token: code, window: 1 }) == null)
            return null;
          try {
            await limit("otp:" + user.id + code, 1, 120);
          } catch {
            return null;
          }
        }
        return { id: user.id, email, name: user.name };
      },
    }),
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
      ? [Google]
      : []),
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") return true;
      if (!profile?.email_verified || !user.email) return false;
      const email = user.email.toLowerCase();
      const u = await db.user.upsert({
        where: { site_email: { site, email } },
        create: { site, email, name: user.name || email, verified: true },
        update: { verified: true },
      });
      return u.active && !u.totp;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const row = await db.user.findUniqueOrThrow({
          where: { site_email: { site, email: user.email.toLowerCase() } },
        });
        token.sub = row.id;
        token.version = row.version;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.sub!;
      Object.assign(session.user, { version: token.version });
      return session;
    },
  },
});
export async function current() {
  const s = await auth();
  if (!s?.user?.id) return null;
  return db.user.findFirst({
    where: {
      site,
      id: s.user.id,
      active: true,
      version: (s.user as any).version,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      verified: true,
      profile: true,
    },
  });
}
