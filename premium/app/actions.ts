"use server";
import { signIn, signOut } from "@/auth";
import { db, site } from "@/lib/db";
import { limit, digest, issue } from "@/lib/security";
import { z } from "zod";
import { hash } from "bcryptjs";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
export async function logout() {
  await signOut({ redirectTo: "/" });
}
export async function google() {
  await signIn("google", { redirectTo: "/dashboard" });
}
export async function account(form: FormData) {
  const { mode, email, password, name, role, token, code } = Object.fromEntries(
    form,
  ) as Record<string, string>;
  let message = "Check your email or password.";
  try {
    const addr = email
      ? z.string().email().max(254).toLowerCase().parse(email)
      : "";
    if (mode === "login") {
      await signIn("credentials", {
        email: addr,
        password,
        code,
        redirectTo: "/dashboard",
      });
      return;
    }
    await limit("account:" + addr, 8, 600);
    const pw = async () =>
      hash(
        z
          .string()
          .min(12)
          .refine((x) => Buffer.byteLength(x) <= 72)
          .parse(password),
        12,
      );
    if (mode === "register" && addr) {
      const u = await db.user.create({
        data: {
          site,
          email: addr,
          password: await pw(),
          name: z.string().trim().min(1).max(90).parse(name),
          role: z.enum(["Buyer", "Seller", "Landlord", "Tenant"]).parse(role),
        },
      });
      message = "Account created. Sign in to continue.";
      if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
        await issue(u.id, addr, "verify");
        message = "Check your inbox for a verification link.";
      }
    } else if (mode === "forgot" && addr) {
      if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
        message =
          "Email recovery is offline. Contact your brokerage administrator.";
      else {
        const u = await db.user.findUnique({
          where: { site_email: { site, email: addr } },
        });
        if (u) await issue(u.id, addr, "reset");
        message = "If the account exists, a reset link has been requested.";
      }
    } else if (["reset", "verify"].includes(mode)) {
      await db.$transaction(async (tx) => {
        const link = await tx.token.delete({
          where: {
            hash: digest(token),
            purpose: mode,
            site,
            expires: { gt: new Date() },
          },
        });
        await tx.user.update({
          where: { id: link.userId },
          data: {
            verified: true,
            ...(mode === "reset"
              ? { password: await pw(), version: { increment: 1 } }
              : {}),
          },
        });
        await tx.token.deleteMany({
          where: { userId: link.userId, purpose: mode },
        });
      });
      message = "Account updated. Please sign in.";
    }
  } catch (e) {
    if (
      e instanceof Error &&
      "digest" in e &&
      String(e.digest).startsWith("NEXT_REDIRECT")
    )
      throw e;
    message =
      e instanceof AuthError
        ? "Check your sign-in details and authenticator code."
        : "Could not complete that request. Check the fields or request a new link.";
  }
  redirect("/login?message=" + encodeURIComponent(message));
}
