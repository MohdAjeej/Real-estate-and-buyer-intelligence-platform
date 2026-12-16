"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  UserRound,
  Heart,
  Search,
  MapPin,
  ArrowUpRight,
  MessageCircle,
  ArrowRight,
} from "lucide-react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { motion } from "framer-motion";
import { gsap } from "gsap";
import { cities, types, photos, money } from "@/lib/data";
import { create } from "zustand";
import { Button } from "./ui/button";
export const useNotice = create<{ text: string; say: (s: string) => void }>(
  (set) => ({ text: "", say: (text) => set({ text }) }),
);
export async function request(path: string, data?: unknown) {
  const r = await fetch(
    "/api/v1/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Request failed");
  return result;
}
export function Client({ children }: { children: React.ReactNode }) {
  const [cache] = useState(() => new QueryClient());
  const { text, say } = useNotice();
  useEffect(() => {
    const c = new URLSearchParams(location.search).get("utm_campaign");
    if (c) sessionStorage.setItem("harbour-campaign", c.slice(0, 150));
  }, []);
  const [chat, set] = useState(false);
  const [messages, update] = useState<any[]>([]);
  const [busy, wait] = useState(false);
  const [thread] = useState(() =>
    typeof window === "undefined"
      ? ""
      : crypto.randomUUID?.() ||
        "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (s) =>
          (
            +s ^
            (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+s / 4)))
          ).toString(16),
        ),
  );
  useEffect(() => {
    const t = setTimeout(() => say(""), 4200);
    return () => clearTimeout(t);
  }, [text, say]);
  return (
    <QueryClientProvider client={cache}>
      {children}
      {text && (
        <div role="status" className="toast">
          {text}
        </div>
      )}
      <div className="chat">
        {chat && (
          <div className="chatpanel">
            <div className="between">
              <b>Harbour assistant</b>
              <button aria-label="Close" onClick={() => set(false)}>
                <X />
              </button>
            </div>
            <p>
              Describe a home, a city and a budget. Please leave out personal
              details. Chats are recorded for service.
            </p>
            <div aria-live="polite">
              {messages.map((m, i) => (
                <article key={i}>
                  <b>{m.q}</b>
                  <p>{m.text}</p>
                  {m.rows?.map((x: any) => (
                    <Link
                      key={x.slug}
                      href={"/property/" + x.slug}
                      onClick={() => set(false)}
                      className="flex gap-2 mb-3"
                    >
                      <img width="65" alt="" src={x.photos[0]} />
                      {x.demo ? "Example · " : ""}
                      {x.address} · {money(x.price)}
                    </Link>
                  ))}
                  <div className="tools">
                    {m.actions?.map(([label, href]: string[]) => (
                      <Link
                        className="underline"
                        href={href}
                        key={label}
                        onClick={() => set(false)}
                      >
                        {label} →
                      </Link>
                    ))}
                  </div>
                </article>
              ))}
            </div>
            <form
              className="flex"
              onSubmit={async (e) => {
                e.preventDefault();
                const el = e.currentTarget;
                const q = String(new FormData(el).get("q"));
                wait(true);
                try {
                  const out = await request("chat", { q, thread });
                  update((v) => [...v, { q, ...out }]);
                  el.reset();
                } catch (e: any) {
                  say(e.message);
                } finally {
                  wait(false);
                }
              }}
            >
              <input
                name="q"
                placeholder="A condo under $800k…"
                required
                maxLength={500}
              />
              <button aria-label="Send" className="btn" disabled={busy}>
                <ArrowRight />
              </button>
            </form>
            <Link href="/consultation" onClick={() => set(false)}>
              Speak with an agent →
            </Link>
          </div>
        )}
        <button className="bubble" aria-label="Chat" onClick={() => set(!chat)}>
          <MessageCircle />
        </button>
      </div>
    </QueryClientProvider>
  );
}
const menus: Record<string, string[][]> = {
  Buy: [
    ["Buyer services", "buy"],
    ["All properties", "properties"],
    ["Luxury homes", "luxury"],
    ["Open houses", "open-houses"],
    ["Pre-construction", "pre-construction"],
    ["Mortgage calculator", "calculator"],
  ],
  Sell: [
    ["Seller services", "sell"],
    ["Home valuation", "valuation"],
  ],
  Rent: [
    ["Find a rental", "properties?purpose=Rent"],
    ["Tenant & landlord services", "rent"],
  ],
  Communities: [
    ["All communities", "communities"],
    ["Market insights", "insights"],
  ],
  About: [
    ["About us", "about"],
    ["Our agents", "agents"],
    ["Journal", "blog"],
    ["Contact us", "contact"],
  ],
};
export function Header({ brand, user }: { brand: string; user: boolean }) {
  const [open, set] = useState(""),
    [mobile, menu] = useState(false);
  const route = usePathname();
  useEffect(() => {
    function close() {
      set("");
      menu(false);
    }
    close();
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [route]);
  return (
    <header className={route === "/" ? "over" : ""}>
      <div className="wrap between">
        <Link href="/" className="brand">
          <svg
            viewBox="0 0 42 40"
            width="40"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M3 37V16L17 5V37M10 37V20L17 14M24 37V5L38 16V37M24 14L31 20V37M17 24H24" />
          </svg>
          {brand}
        </Link>
        <nav className={mobile ? "expanded" : ""}>
          {Object.entries(menus).map(([label, items]) => (
            <div key={label}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  set(open === label ? "" : label);
                }}
                aria-expanded={open === label}
              >
                {label}
                <ChevronDown size={14} />
              </button>
              {open === label && (
                <div className="dropdown">
                  {items.map(([t, url]) => (
                    <Link href={"/" + url} key={t}>
                      {t}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          <Link href="/consultation" className="mobile">
            Book a consultation
          </Link>
        </nav>
        <div className="flex gap-5 items-center">
          <Link href="/dashboard?tab=Saved" aria-label="Saved properties">
            <Heart size={20} />
          </Link>
          <Link
            className="flex items-center gap-2"
            aria-label="Account"
            href={user ? "/dashboard" : "/login"}
          >
            <UserRound size={20} />
            <span className="desktop">{user ? "Account" : "Sign in"}</span>
          </Link>
          <Link href="/consultation" className="gold desktop">
            Book a consultation <ArrowUpRight size={17} />
          </Link>
          <button
            aria-label="Menu"
            className="mobile"
            onClick={(e) => {
              e.stopPropagation();
              menu(!mobile);
            }}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function Hero({
  headline,
  image,
}: {
  headline?: string;
  image?: string;
}) {
  const [slide, move] = useState(0),
    [tab, set] = useState("Buy"),
    [q, search] = useState("");
  const h = useRef<HTMLDivElement>(null);
  const { data } = useQuery({
    queryKey: ["suggest", q],
    enabled: q.length > 1,
    queryFn: () => request("suggest?q=" + encodeURIComponent(q)),
  });
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      gsap.fromTo(
        h.current,
        { y: 14, opacity: 0.2 },
        { y: 0, opacity: 1, duration: 0.7 },
      );
  }, []);
  return (
    <section className="hero">
      <motion.img
        key={slide}
        initial={{ opacity: 0.6 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.65 }}
        fetchPriority="high"
        src={[image || photos(3), photos(2), photos(8)][slide]}
        alt="Greater Toronto architectural collection"
      />
      <div ref={h} className="wrap">
        <div className="eyebrow">Greater Toronto real estate</div>
        <h1>
          {headline || (
            <>
              The art of
              <br />
              <em>finding home.</em>
            </>
          )}
        </h1>
        <p>Explore exceptional homes across Toronto and the GTA.</p>
        <div className="tabs">
          {["Buy", "Sell", "Rent"].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => set(t)}>
              {t}
            </button>
          ))}
        </div>
        <form
          className="finder"
          action={tab === "Sell" ? "/valuation" : "/properties"}
        >
          <MapPin size={21} />
          <input
            placeholder={
              tab === "Sell"
                ? "Enter your property address"
                : "City, neighbourhood, address or MLS®"
            }
            aria-label="Location"
            name="q"
            value={q}
            onChange={(e) => search(e.target.value)}
            list="suggestions"
          />
          <datalist id="suggestions">
            {[...Object.keys(cities), ...(data?.items || [])].map((x, i) => (
              <option key={i} value={x} />
            ))}
          </datalist>
          {tab !== "Sell" && (
            <>
              <input type="hidden" name="purpose" value={tab} />
              <select aria-label="Home type" name="type">
                <option value="">All property types</option>
                {types.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </>
          )}
          <Button>
            <Search size={19} />
            <span>{tab === "Sell" ? "Get valuation" : "Search"}</span>
          </Button>
        </form>
      </div>
      <div className="wrap controls">
        <div>
          0{slide + 1} <progress max="3" value={slide + 1} /> 03
        </div>
        <button
          aria-label="Previous photo"
          onClick={() => move((slide + 2) % 3)}
        >
          <ChevronLeft />
        </button>
        <button aria-label="Next photo" onClick={() => move((slide + 1) % 3)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
