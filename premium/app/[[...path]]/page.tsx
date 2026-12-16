import { db, site, visible, published } from "@/lib/db";
import { current } from "@/auth";
import { cities, slug, photos, money, sections } from "@/lib/data";
import { search } from "@/lib/search";
import {
  Cards,
  MapView,
  Save,
  Share,
  Gallery,
  Filters,
} from "@/components/market";
import { Hero } from "@/components/site";
import { Calculator, Inquiry, Newsletter } from "@/components/forms";
import { account, google } from "@/app/actions";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
type Query = Record<string, string>;
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Query>;
};
const serialize = (x: any) => JSON.parse(JSON.stringify(x));
const titles: Query = {
  buy: "Buy a home",
  sell: "Sell your home",
  valuation: "Home valuation",
  rent: "Rent a home",
  landlord: "List a rental",
  invest: "Invest in property",
  approval: "Mortgage pre-approval",
  properties: "Find a property",
  luxury: "Luxury homes",
  "pre-construction": "Pre-construction",
  "open-houses": "Open houses",
  communities: "Explore communities",
  insights: "Market insights",
  calculator: "Mortgage & investment",
  agents: "Our agents",
  about: "About Harbour",
  blog: "The journal",
  contact: "Contact us",
  consultation: "Book a consultation",
  privacy: "Privacy",
  terms: "Terms of use",
  login: "Sign in",
};
export async function generateMetadata({ params }: Props) {
  const path = (await params).path || [],
    [key, id] = path;
  const prop =
    key === "property" && id
      ? await db.property.findFirst({ where: { ...published, slug: id } })
      : null;
  const title = prop?.title || (id ? id.replaceAll("-", " ") : titles[key]);
  return {
    title: title || "Greater Toronto Real Estate",
    ...(prop?.demo || key === "login" ? { robots: { index: false } } : {}),
    alternates: { canonical: "/" + path.join("/") },
    ...(prop
      ? {
          description: prop.description.slice(0, 155),
          openGraph: { images: prop.photos },
        }
      : {}),
  };
}
function Band({
  title,
  children,
  tag = "Harbour",
  link,
  cream = false,
}: {
  title: string;
  children: ReactNode;
  tag?: string;
  link?: string;
  cream?: boolean;
}) {
  return (
    <section className={"band " + (cream ? "cream" : "")}>
      <div className="wrap">
        <div className="eyebrow">{tag}</div>
        <div className="between">
          <h2>{title}</h2>
          {link && (
            <Link className="more" href={link}>
              View all →
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
function Cover({ title, img = 8 }: { title: string; img?: number }) {
  return (
    <section className="cover">
      <img src={photos(img)} alt="" />
      <div className="wrap">
        <div className="eyebrow">Harbour · Greater Toronto</div>
        <h1>{title}</h1>
      </div>
    </section>
  );
}
function Tiles({ links }: { links: string[][] }) {
  return (
    <div className="cards">
      {links.map(([title, url, pic]) => (
        <Link key={url} className="tile" href={url}>
          <img loading="lazy" src={photos(+pic)} alt="" />
          <h3>{title} →</h3>
        </Link>
      ))}
    </div>
  );
}
const services = [
  ["Buy a home", "/buy", "6"],
  ["Sell your home", "/sell", "3"],
  ["Find a rental", "/rent", "13"],
];
const choices = [
  ["Detached", "/properties?type=Detached", "5"],
  ["Condominiums", "/properties?type=Condo", "2"],
  ["Townhouses", "/properties?type=Townhouse", "10"],
];
function Locations({ all = false }) {
  return (
    <>
      <Tiles
        links={Object.keys(cities)
          .slice(0, 3)
          .map((x, i) => [x, "/communities/" + slug(x), String([8, 12, 7][i])])}
      />
      {all && (
        <div className="tools">
          {Object.keys(cities)
            .slice(3)
            .map((x) => (
              <Link
                className="outline-btn"
                href={"/communities/" + slug(x)}
                key={x}
              >
                {x}
              </Link>
            ))}
        </div>
      )}
    </>
  );
}
async function Market({ city }: { city?: string }) {
  const stats = await db.property.aggregate({
    where: {
      ...visible,
      ...(city ? { city } : {}),
      purpose: "Buy",
      demo: false,
    },
    _avg: { price: true },
    _count: true,
  });
  return (
    <p>
      {stats._count
        ? stats._count +
          " active sale listings · " +
          money(Number(stats._avg.price)) +
          " average asking price in our inventory."
        : "No live sale records available for this market."}{" "}
      Inventory figures represent this brokerage only.
    </p>
  );
}
async function Agents() {
  const list = await db.user.findMany({
    where: { site, role: "Agent", active: true },
    select: { name: true, profile: true },
  });
  return list.length ? (
    <div className="cards">
      {list.map(({ name, profile }, i) => (
        <article className="panel" key={i}>
          <h3>{name}</h3>
          <p>{String((profile as any)?.bio || "")}</p>
          <p>{String((profile as any)?.availability || "")}</p>
          <Link href="/consultation">Request a consultation →</Link>
        </article>
      ))}
    </div>
  ) : (
    <p>
      For help choosing an agent,{" "}
      <Link className="underline" href="/contact">
        contact the office
      </Link>
      .
    </p>
  );
}
async function Home() {
  const content = await db.content.findMany({
    where: { site, published: true },
    orderBy: { updated: "desc" },
  });
  const hero = content.find((x) => x.kind === "Hero"),
    hidden = content.filter((x) => x.kind === "Hide").map((x) => x.title);
  const groups: [number, Query, string][] = [
    [0, { featured: "1" }, "/properties?featured=1"],
    [1, {}, "/properties"],
    [2, { luxury: "1" }, "/luxury"],
    [6, { open: "1" }, "/open-houses"],
    [7, { purpose: "Pre-construction" }, "/pre-construction"],
  ];
  const inventory = await Promise.all(
    groups.map(async ([i, q, url]) => {
      const { rows } = await search(q, 3);
      return { i, url, rows };
    }),
  );
  const list = (i: number) => {
    const g = inventory.find((x) => x.i === i)!;
    return g.rows.length || i === 0 ? (
      <Band
        tag={i === 0 ? "Selected for you" : "Our collection"}
        title={sections[i]}
        link={g.url}
      >
        <Cards items={serialize(g.rows)} />
      </Band>
    ) : null;
  };
  const posts = (kind: string) =>
    content.filter((x) => x.kind === kind).slice(0, 3);
  return (
    <>
      <Hero headline={hero?.title} image={hero?.image || undefined} />
      {[
        list(0),
        list(1),
        list(2),
        <Band title="Find your kind of home" tag="Property types" cream>
          <Tiles links={choices} />
        </Band>,
        <Band title="Explore the GTA" tag="Communities" link="/communities">
          <Locations />
        </Band>,
        <Band title="Search by location" link="/properties?view=map">
          <MapView items={serialize(inventory[1].rows)} />
        </Band>,
        list(6),
        list(7),
        <Band title="Move on your terms" tag="Our services" cream>
          <Tiles links={services} />
        </Band>,
        <Band title="Why Harbour">
          <p>
            Search on your own terms. Compare costs and trade-offs, then share
            your plans with an agent when you’re ready.
          </p>
        </Band>,
        <Band title="What might your home sell for?" link="/valuation" cream>
          <p>Request a local pricing review based on comparable sales.</p>
        </Band>,
        <Band title="Our agents" link="/agents">
          <Agents />
        </Band>,
        <Band title="Plan your budget" tag="Mortgage calculator" cream>
          <Calculator />
        </Band>,
        <Band title="Market insights" link="/insights">
          <Market />
        </Band>,
        posts("Testimonial").length ? (
          <Band title="Client stories">
            {posts("Testimonial").map((x) => (
              <blockquote key={x.id}>
                {x.body} — {x.title}
              </blockquote>
            ))}
          </Band>
        ) : null,
        <Band title="From the journal" link="/blog" cream>
          <Articles rows={posts("Blog")} />
        </Band>,
        <Band title="Common questions">
          {[
            ...posts("FAQ"),
            {
              title: "How do I arrange a viewing?",
              body: "Open a listing and request a time. An agent must confirm your appointment.",
            },
            {
              title: "Where do prices come from?",
              body: "Listings show the asking price supplied by the authorized source. Demo records are labelled and excluded from market figures.",
            },
          ].map((x, i) => (
            <details key={i} className="py-5 border-b border-gray-300">
              <summary>{x.title}</summary>
              <p>{x.body}</p>
            </details>
          ))}
        </Band>,
        <Band title="Get market updates" cream>
          <Newsletter
            sms={
              !!(
                process.env.TWILIO_ACCOUNT_SID &&
                process.env.TWILIO_AUTH_TOKEN &&
                process.env.TWILIO_FROM
              )
            }
            whatsapp={
              !!(
                process.env.TWILIO_ACCOUNT_SID &&
                process.env.TWILIO_AUTH_TOKEN &&
                process.env.TWILIO_WHATSAPP
              )
            }
          />
        </Band>,
        <Band title="Let’s plan your next move">
          <Link href="/consultation" className="btn mt-6">
            Book a consultation →
          </Link>
        </Band>,
      ].map((part, i) =>
        hidden.includes(sections[i]) ? null : <div key={i}>{part}</div>,
      )}
    </>
  );
}
function Articles({
  rows,
}: {
  rows: { title: string; body: string; image?: string | null }[];
}) {
  return (
    <div className="cards">
      {(rows.length
        ? rows
        : [
            {
              title: "Before your first viewing",
              body: "Set a monthly limit including property taxes and maintenance. Visit the neighbourhood at different hours. Ask about past renovations and review documents with a professional.",
              image: photos(2),
            },
          ]
      ).map((x, i) => (
        <article key={i}>
          {x.image && (
            <img className="w-full aspect-video mb-4" src={x.image} alt="" />
          )}
          <h3>{x.title}</h3>
          <p className="whitespace-pre-line">{x.body}</p>
        </article>
      ))}
    </div>
  );
}
async function Results({ q }: { q: Query }) {
  const { rows, page, total } = await search(q);
  const link = (k: string, v: string) =>
    "/properties?" + new URLSearchParams({ ...q, [k]: v }).toString();
  const params = new URLSearchParams(q);
  params.delete("page");
  params.delete("view");
  return (
    <div className="wrap band">
      <h1>
        {q.open
          ? "Open houses"
          : q.luxury
            ? "Luxury homes"
            : q.purpose || "Properties"}
      </h1>
      <Filters q={q} />
      <div className="between">
        <b>{total} results</b>
        <div className="tools">
          {["grid", "list", "map"].map((v) => (
            <Link
              key={v}
              className={(q.view || "grid") === v ? "btn" : "outline-btn"}
              href={link("view", v)}
            >
              {v}
            </Link>
          ))}
          <Save kind="Search" id={params.toString() || "all"} data={q} />
        </div>
      </div>
      {q.view === "map" && <MapView items={serialize(rows)} />}
      <Cards
        items={serialize(rows)}
        list={q.view === "list" || q.view === "map"}
      />
      <div className="tools">
        {page > 1 && (
          <Link href={link("page", String(page - 1))}>← Previous</Link>
        )}
        {total > 12 && <span>Page {page}</span>}
        {page * 12 < total && (
          <Link href={link("page", String(page + 1))}>Next →</Link>
        )}
      </div>
    </div>
  );
}
async function Property({ id }: { id: string }) {
  const x = await db.property.findFirst({
    where: { ...published, slug: id },
    include: { agent: { select: { name: true } } },
  });
  if (!x) notFound();
  const u = await current();
  if (u)
    await db.preference.upsert({
      where: {
        site_userId_kind_key: { site, userId: u.id, kind: "Recent", key: x.id },
      },
      create: { site, userId: u.id, kind: "Recent", key: x.id, data: {} },
      update: { updated: new Date() },
    });
  const similar = await db.property.findMany({
    where: {
      ...visible,
      id: { not: x.id },
      purpose: x.purpose,
      OR: [{ city: x.city }, { type: x.type }],
    },
    take: 3,
  });
  return (
    <div className="wrap band">
      {!x.demo && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "RealEstateListing",
              name: x.title,
              description: x.description,
              image: x.photos,
              datePosted: x.created,
              offers: {
                "@type": "Offer",
                price: String(x.price),
                priceCurrency: "CAD",
              },
            }).replaceAll("<", "\\u003c"),
          }}
        />
      )}
      <div className="eyebrow">
        {x.demo ? "Illustrative example · " : ""}
        {x.type} · {x.status}
      </div>
      <div className="between">
        <h1>{x.title}</h1>
        <div className="tools">
          <Save id={x.id} />
          <Save kind="Compare" id={x.id} />
          <Share />
        </div>
      </div>
      <p>
        {x.address}, {x.city}, ON {x.postal} · {money(Number(x.price))}
        {x.purpose === "Rent" ? "/mo" : ""}
      </p>
      <Gallery photos={x.photos} title={x.title} />
      <div className="duo">
        <div>
          <h2>
            {x.beds} beds · {x.baths} baths
          </h2>
          <p>
            {x.size} ft² · {x.parking} parking · {x.amenities.join(" · ")}
          </p>
          <p>{x.description}</p>
          <p>
            Source {x.reference} · Updated{" "}
            {x.updated.toLocaleDateString("en-CA")} {x.mls && " · MLS " + x.mls}
          </p>
          {x.agent && <p>Listed by {x.agent.name}</p>}
          {x.openAt && (
            <p>
              Open house ·{" "}
              {x.openAt.toLocaleString("en-CA", {
                timeZone: "America/Toronto",
              })}{" "}
              Toronto time
            </p>
          )}
          {Object.entries(x.detail as Record<string, string>).map(
            ([k, v]) =>
              v && (
                <p key={k}>
                  <b>{k} </b>
                  {v.startsWith("https://") ? (
                    <a className="underline" href={v}>
                      Open {k} ↗
                    </a>
                  ) : (
                    v
                  )}
                </p>
              ),
          )}
          <div className="tools">
            <a className="outline-btn" href={"/api/v1/brochure?id=" + x.id}>
              Download brochure
            </a>
            {process.env.WHATSAPP_NUMBER && (
              <a
                href={
                  "https://wa.me/" +
                  process.env.WHATSAPP_NUMBER +
                  "?text=" +
                  encodeURIComponent(x.title)
                }
              >
                WhatsApp
              </a>
            )}
            {Object.hasOwn(cities, x.city) && (
              <Link href={"/communities/" + slug(x.city)}>
                Explore {x.city} →
              </Link>
            )}
          </div>
          <MapView items={serialize([x])} />
        </div>
        {x.status === "Active" ? (
          <Inquiry
            kind={
              x.purpose === "Pre-construction"
                ? "Development"
                : x.openAt
                  ? "Open house"
                  : "Viewing"
            }
            propertyId={x.id}
            city={x.city}
          />
        ) : (
          <Link className="outline-btn" href="/buy">
            Request similar homes →
          </Link>
        )}
      </div>
      {x.purpose === "Buy" && <Calculator price={Number(x.price)} />}
      <div className="pt-14">
        <h2>Similar properties</h2>
        <Cards items={serialize(similar)} />
      </div>
    </div>
  );
}
function Login({ q }: { q: Query }) {
  const mode = q.verify
    ? "verify"
    : q.reset
      ? "reset"
      : ["forgot", "register"].includes(q.mode)
        ? q.mode
        : "login";
  const label = {
    login: "Sign in",
    register: "Create account",
    forgot: "Request password reset",
    reset: "Set password",
    verify: "Verify email",
  }[mode as "login"];
  return (
    <div className="cream band">
      <div className="panel mx-auto w-[90%] max-w-lg">
        <h2>{label}</h2>
        <p role="status">{q.message}</p>
        <form action={account} className="space-y-4">
          <input type="hidden" name="mode" value={mode} />
          <input type="hidden" name="token" value={q.reset || q.verify || ""} />
          {mode === "register" && (
            <>
              <label>
                Name
                <input name="name" required />
              </label>
              <label>
                Account type
                <select name="role">
                  {["Buyer", "Seller", "Landlord", "Tenant"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {!["reset", "verify"].includes(mode) && (
            <label>
              Email
              <input required type="email" name="email" />
            </label>
          )}
          {!["forgot", "verify"].includes(mode) && (
            <label>
              Password {mode !== "login" && "(12 characters minimum)"}
              <input type="password" name="password" minLength={12} required />
            </label>
          )}
          {mode === "login" && (
            <label>
              Authenticator code (if enabled)
              <input name="code" />
            </label>
          )}
          <button className="btn">{label}</button>
        </form>
        {process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && (
          <form action={google}>
            <button className="outline-btn mt-4">Continue with Google</button>
          </form>
        )}
        <div className="tools">
          {mode !== "login" && <Link href="/login">Sign in</Link>}
          <Link href="/login?mode=register">Register</Link>
          <Link href="/login?mode=forgot">Forgot password?</Link>
        </div>
      </div>
    </div>
  );
}
export default async function Page({ params, searchParams }: Props) {
  const path = (await params).path || [];
  if (path.length > 2) notFound();
  const [key, id] = path,
    q = Object.fromEntries(
      Object.entries(await searchParams).filter(
        ([, v]) => typeof v === "string",
      ),
    );
  if (!key) return <Home />;
  if (key === "property" && id) return <Property id={id} />;
  if ((id && key !== "communities") || !Object.hasOwn(titles, key)) notFound();
  if (key === "login") return <Login q={q} />;
  if (["properties", "luxury", "open-houses", "pre-construction"].includes(key))
    return (
      <Results
        q={{
          ...q,
          ...(key === "luxury"
            ? { luxury: "1" }
            : key === "open-houses"
              ? { open: "1" }
              : key === "pre-construction"
                ? { purpose: "Pre-construction" }
                : {}),
        }}
      />
    );
  const kind: Query = {
    buy: "Buyer",
    sell: "Seller",
    rent: "Tenant",
    landlord: "Landlord",
    approval: "Pre-approval",
    valuation: "Seller",
    consultation: "Consultation",
    invest: "Investor",
    contact: "Contact",
  };
  const city =
    id && key === "communities"
      ? Object.keys(cities).find((x) => slug(x) === id)
      : undefined;
  if (id && !city) notFound();
  const content = await db.content.findMany({
    where: {
      site,
      published: true,
      kind:
        key === "blog"
          ? "Blog"
          : key === "insights"
            ? "Insight"
            : city
              ? "Community"
              : "Page",
      ...(city || !["blog", "insights"].includes(key)
        ? { slug: city ? id : key }
        : {}),
    },
    orderBy: { updated: "desc" },
  });
  const copy: Query = {
    buy: "Start with your monthly budget. Check financing, compare recent sales and ask to review disclosures before making an offer.",
    sell: "Request a pricing review. Plan photography, presentation, publication and a showing schedule with an agent.",
    valuation:
      "We compare recent authorized sales by city, home type and size when enough data is available.",
    rent: "Share your rental needs. Confirm lease terms, included utilities, deposits and move-in dates before signing. Do not submit sensitive documents here.",
    about:
      "Harbour brings Toronto property search, private shortlists and one-to-one consultations together.",
    privacy:
      "We use the details you provide to respond to requests. Marketing requires a separate subscription. Chats are recorded. Contact the office to request access, correction or deletion.",
    terms:
      "Confirm availability, pricing and property details with an agent. Calculations are illustrations only. Requests require confirmation.",
  };
  return (
    <>
      <Cover
        title={city || titles[key]}
        img={key === "buy" ? 6 : key === "sell" ? 5 : 8}
      />
      <div className="wrap band">
        {key === "calculator" ? (
          <Calculator />
        ) : key === "agents" ? (
          <Agents />
        ) : city ? (
          <>
            <p>{content[0]?.body || cities[city]}</p>
            <Market city={city} />
            <Link href={"/properties?city=" + city} className="btn">
              Search {city}
            </Link>
            <Cards items={serialize((await search({ city }, 6)).rows)} />
          </>
        ) : key === "communities" ? (
          <Locations all />
        ) : ["insights", "blog"].includes(key) ? (
          <>
            {key === "insights" && <Market />}
            <Articles rows={content} />
          </>
        ) : (
          <div className="duo">
            <div>
              <h2>{content[0]?.title || titles[key]}</h2>
              <p>{content[0]?.body || copy[key]}</p>
              <div className="tools">
                {key === "rent" && (
                  <>
                    <Link className="btn" href="/properties?purpose=Rent">
                      Browse rentals
                    </Link>
                    <Link href="/landlord">Register as landlord →</Link>
                  </>
                )}
                {key === "buy" && (
                  <>
                    <Link className="btn" href="/properties">
                      Search homes
                    </Link>
                    <Link href="/approval">Pre-approval →</Link>
                    <Link href="/invest">Invest →</Link>
                  </>
                )}
                <Link href="/calculator">Calculate costs →</Link>
              </div>
            </div>
            {kind[key] ? (
              <Inquiry kind={kind[key]} address={q.q} defaults={q} />
            ) : (
              <Link href="/contact">Contact us →</Link>
            )}
          </div>
        )}
      </div>
    </>
  );
}
