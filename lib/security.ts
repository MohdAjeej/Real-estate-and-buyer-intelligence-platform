import { db, site, origin } from "./db";
import { createHash, randomBytes } from "node:crypto";
export const digest = (key: string) =>
  createHash("sha256").update(key).digest("hex");
export async function limit(id: string, max = 45, seconds = 60) {
  const key = digest(id + ":" + Math.floor(Date.now() / 1000 / seconds));
  const r = await db.rate.upsert({
    where: { site_key: { site, key } },
    create: { site, key, expires: new Date(Date.now() + seconds * 1000) },
    update: { count: { increment: 1 } },
  });
  if (r.count > max) throw Error("Too many requests. Try again later.");
}
export async function mail(to: string, subject: string, text: string) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
    throw Error("Email service is disconnected");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Email delivery failed");
}
export async function issue(userId: string, to: string, purpose: string) {
  const code = randomBytes(32).toString("hex");
  await db.token.create({
    data: {
      site,
      userId,
      hash: digest(code),
      purpose,
      expires: new Date(Date.now() + 1800000),
    },
  });
  await mail(
    to,
    "Harbour account",
    origin +
      "/login?" +
      purpose +
      "=" +
      code +
      "\nThis private link expires in 30 minutes.",
  );
}
