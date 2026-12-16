import "dotenv/config";
import { Queue, Worker } from "bullmq";
import { site, db, origin } from "./lib/db";
import { mail } from "./lib/security";
import { syncFeed } from "./lib/jobs";
const url = new URL(process.env.REDIS_URL || "redis://localhost:6379");
const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: url.username || undefined,
  password: url.password || undefined,
  ...(url.protocol === "rediss:" ? { tls: {} } : {}),
};
const name = "harbour-" + site;
const q = new Queue(name, { connection });
const worker = new Worker(
  name,
  async (job) => {
    if (job.name === "feed") return syncFeed();
    const rows = await db.delivery.findMany({
      where: { site, state: "Pending", due: { lte: new Date() } },
      take: 100,
      include: { campaign: true, subscription: true },
    });
    for (const d of rows) {
      const c = d.campaign,
        s = d.subscription;
      const claim = await db.delivery.updateMany({
        where: { id: d.id, site, state: "Pending" },
        data: { state: "Sending" },
      });
      if (!claim.count) continue;
      let state = "Skipped";
      try {
        const valid = await db.subscription.findFirst({
          where: { id: s.id, site, enabled: true },
        });
        const send = await db.campaign.findFirst({
          where: { id: c.id, site, active: true },
        });
        if (valid && send && process.env.SENDER_ADDRESS) {
          const text =
            c.body +
            "\n" +
            process.env.SENDER_ADDRESS +
            "\nUnsubscribe " +
            origin +
            "/unsubscribe?token=" +
            s.token;
          if (c.channel === "Email") await mail(s.email, c.title, text);
          else {
            const prefix = c.channel === "WhatsApp" ? "whatsapp:" : "";
            const account = process.env.TWILIO_ACCOUNT_SID;
            const from = prefix
              ? process.env.TWILIO_WHATSAPP
              : process.env.TWILIO_FROM;
            if (!s.phone || !account || !from || !process.env.TWILIO_AUTH_TOKEN)
              throw Error();
            const r = await fetch(
              "https://api.twilio.com/2010-04-01/Accounts/" +
                account +
                "/Messages.json",
              {
                method: "POST",
                signal: AbortSignal.timeout(12000),
                headers: {
                  Authorization:
                    "Basic " +
                    Buffer.from(
                      account + ":" + process.env.TWILIO_AUTH_TOKEN,
                    ).toString("base64"),
                },
                body: new URLSearchParams({
                  From: prefix + from,
                  To: prefix + s.phone,
                  Body: text,
                }),
              },
            );
            if (!r.ok) throw Error();
          }
          state = "Accepted";
        }
      } catch {
        state = "Failed";
      }
      await db.delivery.update({ where: { id: d.id }, data: { state } });
    }
    await db.rate.deleteMany({ where: { site, expires: { lt: new Date() } } });
    await db.token.deleteMany({ where: { site, expires: { lt: new Date() } } });
  },
  { connection },
);
worker.on("failed", () => console.error("Job failed"));
q.upsertJobScheduler(
  "minute",
  { every: 60000 },
  { name: "send", opts: { removeOnComplete: 30, removeOnFail: 30 } },
);
if (process.env.FEED_APPROVED === "yes")
  q.upsertJobScheduler(
    "inventory",
    { every: 3600000 },
    { name: "feed", opts: { removeOnComplete: 30, removeOnFail: 30 } },
  );
