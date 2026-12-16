import { db, site, visible, origin, published } from "@/lib/db";
import { current } from "@/auth";
import { limit, digest } from "@/lib/security";
import { intake, listing, score } from "@/lib/rules";
import { search, extract } from "@/lib/search";
import { roles, access, stages, slug, money } from "@/lib/data";
import { z } from "zod";
import {
  randomUUID,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { hash } from "bcryptjs";
import { TOTP, Secret } from "otpauth";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { generate, trigger, syncFeed } from "@/lib/jobs";
import { Prisma } from "@prisma/client";
const uuid = z.string().uuid(),
  label = z.string().trim().min(1).max(150);
const json = (x: unknown, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private,no-store" },
  });
function check(ok: unknown, message = "Permission denied"): asserts ok {
  if (!ok) throw new Error(message);
}
type Context = { params: Promise<{ route: string[] }> };
async function handler(req: Request, { params }: Context) {
  try {
    const key = (await params).route.join("/"),
      url = new URL(req.url),
      q = Object.fromEntries(url.searchParams),
      get = req.method === "GET";
    const ip = req.headers.get("x-real-ip") || "local";
    const hook = !get && key === "webhook";
    if (!get) {
      if (!hook) check(req.headers.get("origin") === origin, "Origin mismatch");
      check(
        req.headers.get("content-type")?.startsWith("application/json"),
        "JSON required",
      );
      await limit("write:" + ip, 100);
    }
    const raw = get ? "" : await req.text();
    check(raw.length < 1000000, "Request too large");
    if (hook) {
      const secret = process.env.LEAD_WEBHOOK_SECRET;
      const ts = req.headers.get("x-harbour-time") || "";
      check(
        secret &&
          secret.length >= 32 &&
          /^\d{10}$/.test(ts) &&
          Math.abs(Date.now() / 1000 - Number(ts)) < 300,
      );
      const expected = createHmac("sha256", secret)
        .update(ts + "." + raw)
        .digest();
      const given = Buffer.from(
        req.headers.get("x-harbour-signature") || "",
        "hex",
      );
      check(
        given.length === expected.length && timingSafeEqual(expected, given),
      );
      await limit("hook:" + expected.toString("hex"), 1, 600);
    }
    const p = get ? q : z.record(z.string(), z.any()).parse(JSON.parse(raw));
    const u = hook ? null : await current();
    const log = (action: string, target: string) =>
      db.audit.create({
        data: { site, actor: u?.id || "visitor", action, target },
      });
    if (get) {
      if (key === "personal" && u) {
        const [preferences, messages, requests] = await Promise.all([
          db.preference.findMany({
            where: { site, userId: u.id },
            select: { kind: true, data: true, created: true },
          }),
          db.message.findMany({
            where: { site, userId: u.id },
            select: { question: true, answer: true, created: true },
          }),
          db.lead.findMany({
            where: { site, customerId: u.id },
            select: { kind: true, stage: true, created: true },
          }),
        ]);
        return new Response(
          JSON.stringify(
            { profile: u, preferences, messages, requests },
            null,
            2,
          ),
          {
            headers: {
              "Content-Type": "application/json",
              "Content-Disposition": 'attachment; filename="harbour-data.json"',
              "Cache-Control": "private, no-store",
            },
          },
        );
      }
      if (key === "properties") return json(await search(q));
      if (key === "suggest") {
        const r = await search({ q: q.q }, 6);
        return json({ items: r.rows.map((x) => x.address) });
      }
      if (key === "preferences")
        return json({
          logged: !!u,
          rows: u
            ? await db.preference.findMany({
                where: {
                  site,
                  userId: u.id,
                  kind: { in: ["Compare", "Saved", "Search"] },
                },
                select: { key: true, kind: true },
              })
            : [],
        });
      if (key === "brochure") {
        const x = await db.property.findFirstOrThrow({
          where: { ...published, id: uuid.parse(q.id) },
        });
        return new Response(
          [
            x.demo ? "EXAMPLE" : "Harbour",
            x.title,
            x.address,
            x.city,
            x.type,
            money(Number(x.price)),
            x.beds + " beds · " + x.baths + " baths",
            x.description,
            x.amenities.join(", "),
            x.reference,
            origin + "/property/" + x.slug,
          ].join("\n\n"),
          {
            headers: {
              "Content-Disposition": 'attachment; filename="property.txt"',
              "Content-Type": "text/plain",
            },
          },
        );
      }
      if (key === "download" && u) {
        const doc = await db.preference.findFirstOrThrow({
          where: { site, userId: u.id, kind: "Document", id: uuid.parse(q.id) },
        });
        return json({
          url: await getSignedUrl(
            storage(),
            new GetObjectCommand({
              Bucket: process.env.S3_BUCKET,
              Key: doc.key,
              ResponseContentDisposition: "attachment",
            }),
            { expiresIn: 120 },
          ),
        });
      }
      if (key === "export" && u && access(u.role).manager) {
        const rows = await db.lead.findMany({ where: { site }, take: 10000 });
        const headers = [
          "name",
          "email",
          "phone",
          "kind",
          "city",
          "min",
          "max",
          "source",
          "campaign",
          "consent",
          "score",
          "stage",
          "temperature",
          "created",
        ] as const;
        const values = [
          Array.from(headers),
          ...rows.map((l) =>
            headers.map((k) => String(l[k] ?? "").replace(/^([=+@-])/, "'$1")),
          ),
        ];
        if (q.format === "xlsx") {
          const { Workbook } = await import("exceljs");
          const book = new Workbook();
          book.addWorksheet("Leads").addRows(values);
          return new Response(new Uint8Array(await book.xlsx.writeBuffer()), {
            headers: {
              "Content-Disposition": 'attachment; filename="leads.xlsx"',
              "Cache-Control": "no-store",
            },
          });
        }
        return new Response(
          values
            .map((row) =>
              row.map((x) => '"' + x.replaceAll('"', '""') + '"').join(","),
            )
            .join("\r\n"),
          {
            headers: {
              "Content-Type": "text/csv",
              "Content-Disposition": 'attachment; filename="leads.csv"',
              "Cache-Control": "no-store",
            },
          },
        );
      }
      return json({ error: "Resource unavailable" }, 404);
    }
    if (key === "subscribe") {
      const email = z.string().email().toLowerCase().parse(p.email);
      check(p.consent === "on");
      const channel = z
        .enum(["Email", "SMS", "WhatsApp"])
        .default("Email")
        .parse(p.channel);
      const phone =
        channel === "Email"
          ? null
          : z
              .string()
              .regex(/^\+[1-9]\d{7,14}$/)
              .parse(p.phone);
      if (phone)
        check(
          process.env.TWILIO_ACCOUNT_SID &&
            process.env.TWILIO_AUTH_TOKEN &&
            (channel === "SMS"
              ? process.env.TWILIO_FROM
              : process.env.TWILIO_WHATSAPP),
        );
      await db.subscription.upsert({
        where: { site_email_channel: { site, email, channel } },
        create: {
          site,
          email,
          channel,
          phone,
          token: randomBytes(32).toString("hex"),
        },
        update: {},
      });
      await log(channel + " signup", digest(email));
      await trigger("Signup", email, "signup", channel);
      return json({ ok: true });
    }
    if (key === "unsubscribe") {
      await db.subscription.updateMany({
        where: { site, token: label.parse(p.token) },
        data: { enabled: false },
      });
      return json({ ok: true });
    }
    if (key === "chat") {
      await limit("chat:" + ip, 25);
      const text = z.string().min(1).max(500).parse(p.q),
        thread = uuid.parse(p.thread);
      const query = extract(text);
      const result = await search(query, 4);
      const actions: string[][] = [];
      const qs = new URLSearchParams(query).toString();
      if (Object.keys(query).length)
        actions.push(["See matches", "/properties?" + qs]);
      if (/mortgage|loan|payment|calcul|afford|hypoth/i.test(text))
        actions.push(["Calculate payments", "/calculator"]);
      if (/sell|worth|valuat|vendre/i.test(text))
        actions.push(["Request a valuation", "/valuation?" + qs]);
      if (/compar/i.test(text))
        actions.push(["Compare selected homes", "/dashboard?tab=Compare"]);
      if (/book|agent|appointment|tour|visit|rendez/i.test(text))
        actions.push(["Request a meeting", "/consultation"]);
      actions.push(
        query.purpose === "Rent"
          ? ["Share rental criteria", "/rent?" + qs]
          : ["Share your criteria", "/buy?" + qs],
        ["Talk to the team", "/contact"],
      );
      const answer = await generate(text, query, result.total);
      await db.message.create({
        data: { site, userId: u?.id, thread, question: text, answer },
      });
      return json({
        text: answer,
        actions,
        rows: Object.keys(query).length ? result.rows : [],
      });
    }
    if (hook || key === "leads" || key === "import") {
      const bulk = key === "import";
      if (bulk) check(u && access(u.role).manager);
      const inputs = bulk
        ? z.array(intake).min(1).max(150).parse(p.rows)
        : [intake.parse(p)];
      const agents = await db.user.findMany({
        where: { site, role: "Agent", active: true },
        select: { id: true },
        orderBy: { created: "asc" },
      });
      for (const l of inputs) {
        const x = l.propertyId
          ? await db.property.findFirstOrThrow({
              where: { ...visible, id: l.propertyId },
            })
          : null;
        const candidate =
          agents.find((a) => a.id === x?.agentId)?.id ||
          agents[parseInt(digest(l.email).slice(0, 6), 16) % agents.length]?.id;
        const {
          name,
          email,
          phone,
          kind,
          city,
          min,
          max,
          campaign,
          propertyId,
          consent,
          ...details
        } = l;
        const customerId =
          u && u.email === email && !access(u.role).staff ? u.id : null;
        await db.$transaction(async (tx) => {
          const lead = await tx.lead.upsert({
            where: { site_email_kind: { site, email, kind } },
            create: {
              site,
              name,
              email,
              phone,
              kind,
              city,
              min,
              max,
              details,
              source: hook
                ? l.source || "Authorized API"
                : bulk
                  ? "Authorized import"
                  : "Website",
              campaign,
              propertyId,
              consent,
              customerId,
              agentId: candidate,
              ...score(l),
            },
            update: { updated: new Date() },
          });
          if (customerId && lead.customerId === customerId) {
            await tx.lead.update({
              where: { site, id: lead.id },
              data: {
                name,
                phone,
                city,
                min,
                max,
                details,
                propertyId,
                ...score(l),
              },
            });
          }
          await tx.activity.createMany({
            data: [
              {
                site,
                leadId: lead.id,
                action: "Inquiry",
                text: JSON.stringify({
                  details,
                  propertyId,
                  consent,
                  campaign,
                  city,
                  min,
                  max,
                }),
              },
              {
                site,
                leadId: lead.id,
                action: "Task",
                text: "Review and validate enquiry",
                due: new Date(Date.now() + 86400000),
              },
              ...(l.when
                ? [
                    {
                      site,
                      leadId: lead.id,
                      action:
                        lead.customerId && lead.customerId !== customerId
                          ? "Task"
                          : "Appointment",
                      text: "Requested " + kind,
                      due: new Date(l.when),
                    },
                  ]
                : []),
            ],
          });
        });
      }
      const l = inputs[0];
      if (l.kind === "Seller" && l.city && l.type && l.size) {
        const matches = await db.property.findMany({
          where: {
            site,
            city: l.city,
            type: l.type,
            size: {
              gte: Math.ceil(l.size * 0.85),
              lte: Math.floor(l.size * 1.15),
            },
            status: "Sold",
            deleted: null,
            demo: false,
            purpose: "Buy",
            updated: { gte: new Date(Date.now() - 180 * 86400000) },
          },
          select: { detail: true },
        });
        const prices = matches
          .map((x) => Number((x.detail as any)?.["Authorized sale price"]))
          .filter((x) => x > 0 && isFinite(x))
          .sort((a, b) => a - b);
        if (prices.length >= 3)
          return json({
            estimate:
              (prices[Math.floor((prices.length - 1) / 2)] +
                prices[Math.floor(prices.length / 2)]) /
              2,
            count: prices.length,
          });
      }
      return json({ ok: true });
    }
    if (!u) return json({ error: "Please sign in first" }, 401);
    const a = access(u.role);
    if (key === "clear") {
      check(p.confirm === true);
      await db.$transaction([
        db.preference.deleteMany({
          where: {
            site,
            userId: u.id,
            kind: { in: ["Recent", "Saved", "Compare", "Search"] },
          },
        }),
        db.message.deleteMany({ where: { site, userId: u.id } }),
      ]);
      await log("Clear personal history", u.id);
      return json({ ok: true });
    }
    if (key === "preferences") {
      const kind = z.enum(["Compare", "Search", "Saved"]).parse(p.kind),
        id = z.string().min(1).max(1400).parse(p.key);
      if (kind !== "Search")
        await db.property.findFirstOrThrow({
          where: { ...published, id: uuid.parse(id) },
        });
      const where = {
        site_userId_kind_key: { site, userId: u.id, kind, key: id },
      };
      if (await db.preference.findUnique({ where }))
        await db.preference.delete({ where });
      else
        await db.preference.create({
          data: {
            ...where.site_userId_kind_key,
            data: z.record(z.string(), z.string()).parse(p.data || {}),
          },
        });
      return json({ ok: true });
    }
    if (key === "brand") {
      check(a.admin);
      const name = label.max(45).parse(p.name);
      await db.brokerage.update({ where: { key: site }, data: { name } });
      await log("Brand", site);
      return json({ ok: true });
    }
    if (key === "profile") {
      const name = label.parse(p.name),
        bio = z.string().max(800).parse(p.bio);
      await db.user.update({
        where: { site, id: u.id },
        data: {
          name,
          profile: {
            bio,
            availability: z
              .string()
              .max(300)
              .parse(p.availability || ""),
          },
        },
      });
      return json({ ok: true });
    }
    if (key === "mfa") {
      const account = await db.user.findUniqueOrThrow({
        where: { id: u.id, site },
        select: { password: true, totp: true },
      });
      check(
        account.password && !account.totp,
        "Requires a password and no existing authenticator",
      );
      if (!p.code) {
        const secret = new Secret({ size: 20 }).base32;
        await db.token.create({
          data: {
            site,
            userId: u.id,
            purpose: "mfa",
            hash: digest(secret),
            expires: new Date(Date.now() + 300000),
          },
        });
        return json({ secret });
      }
      const secret = label.parse(p.secret);
      check(
        new TOTP({ secret }).validate({ token: String(p.code) }) != null,
        "Incorrect authenticator code",
      );
      await db.token.delete({
        where: {
          site,
          userId: u.id,
          hash: digest(secret),
          purpose: "mfa",
          expires: { gt: new Date() },
        },
      });
      await db.user.update({
        where: { site, id: u.id },
        data: { totp: secret, version: { increment: 1 } },
      });
      return json({ ok: true });
    }
    if (key === "document") {
      const bytes = z.string().max(900000).parse(p.bytes);
      const data = Buffer.from(bytes, "base64");
      check(
        data.subarray(0, 5).toString() === "%PDF-",
        "Upload a PDF below 650 KB",
      );
      const file = site + "/" + u.id + "/" + randomUUID() + ".pdf";
      await storage().send(
        new PutObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: file,
          Body: data,
          ContentType: "application/pdf",
        }),
      );
      await db.preference.create({
        data: {
          site,
          userId: u.id,
          key: file,
          kind: "Document",
          data: { name: label.parse(p.name) },
        },
      });
      return json({ ok: true });
    }
    if (key === "users") {
      check(a.admin);
      const role = z.enum(roles).parse(p.role);
      if (u.role !== "Super Admin") check(!access(role).admin);
      const email = z.string().email().toLowerCase().parse(p.email);
      check(email !== u.email);
      if (p.id) {
        const old = await db.user.findFirstOrThrow({
          where: { site, id: uuid.parse(p.id) },
        });
        check(
          old.id !== u.id &&
            old.role !== "Super Admin" &&
            (u.role === "Super Admin" || !access(old.role).admin),
        );
        await db.user.update({
          where: { site, id: old.id },
          data: { role, active: Boolean(p.active), version: { increment: 1 } },
        });
      } else
        await db.user.create({
          data: {
            site,
            email,
            name: label.parse(p.name),
            password: await hash(
              z
                .string()
                .min(14)
                .refine((x) => Buffer.byteLength(x) <= 72)
                .parse(p.password),
              12,
            ),
            role,
          },
        });
      await log(key, email);
      return json({ ok: true });
    }
    if (key === "properties") {
      check(a.crm);
      const id = p.id ? uuid.parse(p.id) : undefined;
      const existing = id
        ? await db.property.findFirstOrThrow({
            where: { site, id, ...(!a.manager ? { agentId: u.id } : {}) },
          })
        : null;
      if (existing && p.remove) {
        await db.property.update({
          where: { site, id },
          data: { deleted: new Date() },
        });
        await log("archive", existing.id);
        return json({ ok: true });
      }
      const { authorized, ...data } = listing.parse(p);
      const agentId = a.manager ? p.agentId || null : u.id;
      if (agentId)
        await db.user.findFirstOrThrow({
          where: { id: uuid.parse(agentId), site, role: "Agent", active: true },
        });
      let ownerId = existing?.ownerId || null;
      if (a.admin && "ownerId" in p) {
        ownerId = p.ownerId ? uuid.parse(p.ownerId) : null;
        if (ownerId)
          await db.user.findFirstOrThrow({
            where: {
              site,
              id: ownerId,
              active: true,
              role: { in: ["Seller", "Landlord"] },
            },
          });
      }
      const priceChange = !existing || Number(existing.price) !== data.price;
      const record = await db.$transaction(async (tx) => {
        const x = existing
          ? await tx.property.update({
              where: { site, id },
              data: { ...data, agentId, ownerId },
            })
          : await tx.property.create({
              data: {
                ...data,
                agentId,
                ownerId,
                site,
                slug: slug(data.title) + "-" + randomUUID().slice(0, 8),
              },
            });
        if (priceChange)
          await tx.priceHistory.create({
            data: { site, propertyId: x.id, price: x.price },
          });
        return x;
      });
      await log(key, record.id);
      if (!record.demo && record.status === "Active" && priceChange)
        await trigger(
          !existing ? "New listing" : "Price change",
          undefined,
          record.id + ":" + record.updated.toISOString(),
        );
      return json({ ok: true });
    }
    if (["move", "note", "assign", "complete", "withdraw"].includes(key)) {
      check(a.crm);
      const lead = await db.lead.findFirstOrThrow({
        where: {
          site,
          id: uuid.parse(p.id),
          ...(!a.manager ? { agentId: u.id } : {}),
        },
      });
      if (key === "complete")
        await db.activity.update({
          where: { id: uuid.parse(p.item), site, leadId: lead.id },
          data: { done: true },
        });
      else if (key === "note") {
        const action = z
          .enum([
            "Note",
            "Call",
            "Task",
            "Appointment",
            "Deal",
            "Recommendation",
          ])
          .parse(p.action);
        if (["Call", "Appointment", "Recommendation"].includes(action))
          check(lead.consent, "Permission withdrawn");
        const due = p.due ? z.coerce.date().parse(p.due) : null;
        if (["Task", "Appointment"].includes(action))
          check(due, "Choose a time");
        const amount = p.amount
            ? z.coerce.number().nonnegative().parse(p.amount)
            : null,
          commission = p.commission
            ? z.coerce.number().nonnegative().parse(p.commission)
            : null;
        await db.activity.create({
          data: {
            site,
            leadId: lead.id,
            action,
            text: z.string().min(1).max(2000).parse(p.text),
            due,
            amount,
            commission,
          },
        });
      } else {
        const patch: Prisma.LeadUncheckedUpdateInput = {};
        if (key === "assign") {
          check(a.manager);
          if (p.agentId)
            await db.user.findFirstOrThrow({
              where: {
                site,
                active: true,
                role: "Agent",
                id: uuid.parse(p.agentId),
              },
            });
          patch.agentId = p.agentId || null;
        } else if (key === "move") patch.stage = z.enum(stages).parse(p.stage);
        else patch.consent = false;
        await db.$transaction([
          db.lead.update({ where: { id: lead.id, site }, data: patch }),
          db.activity.create({
            data: {
              site,
              leadId: lead.id,
              action: key,
              text: JSON.stringify(patch),
            },
          }),
        ]);
      }
      await log(key, lead.id);
      return json({ ok: true });
    }
    if (key === "content") {
      check(a.marketing);
      const kind = z
        .enum([
          "Blog",
          "FAQ",
          "Testimonial",
          "Community",
          "Page",
          "Hero",
          "Hide",
          "Insight",
        ])
        .parse(p.kind);
      const title = label.parse(p.title),
        body = z.string().max(12000).parse(p.body);
      const image = p.image
        ? z.string().url().startsWith("https://").parse(p.image)
        : null;
      const s = kind === "Hero" ? "main" : slug(p.slug || title);
      const data = {
        site,
        kind,
        title,
        body,
        image,
        published: !!p.published,
        slug: s,
      };
      await db.content.upsert({
        where: { site_kind_slug: { site, kind, slug: s } },
        update: data,
        create: data,
      });
      await log(kind, s);
      return json({ ok: true });
    }
    if (key === "pause") {
      check(a.marketing);
      await db.campaign.update({
        where: { id: uuid.parse(p.id), site },
        data: { active: false },
      });
      await log("Pause campaign", p.id);
      return json({ ok: true });
    }
    if (key === "campaign") {
      check(a.marketing);
      const data = z
        .object({
          title: label,
          body: z.string().min(10).max(1400),
          trigger: z.enum([
            "Scheduled",
            "Signup",
            "New listing",
            "Price change",
          ]),
          delay: z.coerce.number().int().min(0).max(525600),
          segment: z.enum(["All", "Buyer", "Seller", "Tenant", "Investor"]),
          start: z.coerce.date(),
          channel: z.enum(["Email", "SMS", "WhatsApp"]),
        })
        .parse(p);
      const row = await db.campaign.create({ data: { site, ...data } });
      if (data.trigger === "Scheduled")
        await trigger("Scheduled", undefined, row.id);
      await log(key, row.id);
      return json({ ok: true });
    }
    if (key === "sync") {
      check(a.admin);
      return json(await syncFeed());
    }
    return json({ error: "Unknown resource" }, 404);
  } catch (e: any) {
    if (e instanceof SyntaxError) return json({ error: "Invalid JSON" }, 400);
    if (e instanceof z.ZodError)
      return json(
        {
          error: e.issues
            .map((i) => i.path.join(".") + " " + i.message)
            .join(" · ")
            .slice(0, 360),
        },
        422,
      );
    if (e?.code === "P2002") return json({ error: "Duplicate record" }, 409);
    if (e?.message?.startsWith("Too many"))
      return json({ error: e.message }, 429);
    if (e?.message === "Permission denied")
      return json({ error: e.message }, 403);
    return json(
      {
        error: [
          "Requires a password and no existing authenticator",
          "Origin mismatch",
          "Choose a time",
          "Permission withdrawn",
          "Incorrect authenticator code",
          "Feed disconnected",
          "Upload a PDF below 650 KB",
        ].includes(e.message)
          ? e.message
          : "Please check the input and your permissions.",
      },
      400,
    );
  }
}
function storage() {
  check(process.env.S3_BUCKET);
  return new S3Client({
    region: process.env.AWS_REGION || "ca-central-1",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: !!process.env.S3_ENDPOINT,
  });
}
export { handler as GET, handler as POST };
