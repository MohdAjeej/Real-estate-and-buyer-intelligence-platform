import { current } from "@/auth";
import { logout } from "../actions";
import { db, site, published } from "@/lib/db";
import { access } from "@/lib/data";
import { redirect } from "next/navigation";
import { Board } from "@/components/board";
export default async function Page() {
  const u = await current();
  if (!u) redirect("/login");
  const a = access(u.role);
  const leads = await db.lead.findMany({
    where: {
      site,
      ...(a.manager ? {} : a.crm ? { agentId: u.id } : { customerId: u.id }),
    },
    orderBy: { updated: "desc" },
    include: { rowsActivitylead: { orderBy: { created: "desc" } } },
  });
  const prefs = await db.preference.findMany({
    where: { site, userId: u.id },
    orderBy: { updated: "desc" },
  });
  const inventory = await db.property.findMany({
    where: a.manager
      ? { site, deleted: null }
      : a.crm
        ? { site, agentId: u.id, deleted: null }
        : {
            ...published,
            OR: [
              {
                id: {
                  in: prefs
                    .map((x) => x.key)
                    .filter((s) =>
                      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s),
                    ),
                },
              },
              { city: { in: leads.map((x) => x.city || "") } },
            ],
          },
    orderBy: { updated: "desc" },
  });
  const [users, content, audit, campaigns, messages] = await Promise.all([
    a.manager
      ? db.user.findMany({
          where: { site, ...(!a.admin ? { role: "Agent" } : {}) },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        })
      : [],
    a.marketing
      ? db.content.findMany({ where: { site }, orderBy: { updated: "desc" } })
      : [],
    a.admin
      ? db.audit.findMany({
          where: { site },
          orderBy: { created: "desc" },
          take: 100,
        })
      : [],
    a.marketing
      ? db.campaign.findMany({
          where: { site },
          include: { rowsDeliverycampaign: { select: { state: true } } },
        })
      : [],
    db.message.findMany({
      where: { site, ...(!a.manager ? { userId: u.id } : {}) },
      orderBy: { created: "desc" },
      take: 50,
    }),
  ]);
  const integrations = {
    AI: !!process.env.OPENAI_API_KEY,
    "Google Maps": !!process.env.NEXT_PUBLIC_MAPS_KEY,
    "Google sign-in":
      !!process.env.AUTH_GOOGLE_ID && !!process.env.AUTH_GOOGLE_SECRET,
    Feed: !!process.env.LISTING_FEED && process.env.FEED_APPROVED === "yes",
    Email: !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM,
    Storage: !!process.env.S3_BUCKET,
    Redis: !!process.env.REDIS_URL,
    Twilio: !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN,
  };
  const owned = ["Seller", "Landlord"].includes(u.role)
    ? await db.property.findMany({
        where: { site, ownerId: u.id, deleted: null },
        select: {
          title: true,
          id: true,
          status: true,
          price: true,
          address: true,
        },
      })
    : [];
  const brand = a.admin
    ? await db.brokerage.findUnique({
        where: { key: site },
        select: { name: true },
      })
    : null;
  const data = {
    owned,
    brand,
    u,
    prefs,
    inventory,
    leads: a.crm
      ? leads
      : leads.map((x) => ({
          id: x.id,
          kind: x.kind,
          stage: x.stage,
          rowsActivitylead: x.rowsActivitylead
            .filter((t) => ["Appointment", "Recommendation"].includes(t.action))
            .map(({ id, action, text, due, created, done }) => ({
              id,
              action,
              text,
              due,
              created,
              done,
            })),
        })),
    users,
    content,
    audit,
    campaigns,
    messages,
    integrations,
  };
  return (
    <div className="workspace">
      <Board data={JSON.parse(JSON.stringify(data))} />
      <form action={logout} className="wrap pb-8">
        <button className="outline-btn">Sign out</button>
      </form>
    </div>
  );
}
