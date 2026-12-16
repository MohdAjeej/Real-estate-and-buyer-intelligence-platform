import { PrismaClient } from "@prisma/client";
const globalDb = globalThis as unknown as { db: PrismaClient };
export const db = globalDb.db ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDb.db = db;
export const site = process.env.BROKERAGE || "harbour";
export const origin = process.env.AUTH_URL || "http://localhost:3000";
export const visible = {
  site,
  deleted: null,
  status: "Active",
  ...(process.env.DEMO_MODE === "true" ? {} : { demo: false }),
};
export const published = {
  ...visible,
  status: { in: ["Active", "Sold", "Pending", "Leased"] },
};
