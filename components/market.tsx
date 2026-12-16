"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Heart,
  BedDouble,
  Bath,
  Maximize,
  Scale,
  Share2,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { money, types, cities } from "@/lib/data";
import { request, useNotice } from "./site";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
export function Save({
  id,
  kind = "Saved",
  data = {},
}: {
  id: string;
  kind?: string;
  data?: any;
}) {
  const router = useRouter(),
    say = useNotice((s) => s.say);
  const { data: prefs, refetch } = useQuery({
    queryKey: ["prefs"],
    queryFn: () => request("preferences"),
  });
  const on = prefs?.rows?.some((x: any) => x.kind === kind && x.key === id);
  return (
    <button
      aria-label={kind === "Saved" ? "Favourite" : kind}
      title={kind}
      className={kind === "Search" ? "outline-btn" : "round"}
      aria-pressed={!!on}
      onClick={async () => {
        try {
          if (!prefs?.logged) {
            router.push("/login");
            return;
          }
          await request("preferences", { kind, key: id, data });
          await refetch();
          router.refresh();
          say(
            on
              ? "Removed"
              : kind === "Compare"
                ? "Added to comparison in your dashboard"
                : "Saved to your dashboard",
          );
        } catch (e: any) {
          say(e.message);
        }
      }}
    >
      {kind === "Saved" ? (
        <Heart size={18} fill={on ? "currentColor" : "none"} />
      ) : kind === "Compare" ? (
        <Scale size={19} />
      ) : on ? (
        "Remove search"
      ) : (
        "Save search"
      )}
    </button>
  );
}
export function Cards({
  items,
  list = false,
}: {
  items: any[];
  list?: boolean;
}) {
  if (!items.length)
    return (
      <div className="panel my-6">
        No matching properties available.{" "}
        <Link className="underline" href="/buy">
          Request a shortlist
        </Link>
      </div>
    );
  return (
    <div className={list ? "stack" : "cards"}>
      {items.map((x) => (
        <article key={x.id} className="property">
          <div className="picture">
            <Link href={"/property/" + x.slug}>
              <img src={x.photos[0]} alt={x.title} loading="lazy" />
            </Link>
            <div className="flag">
              {x.demo ? "DEMO · " : ""}
              {x.status !== "Active"
                ? x.status
                : x.purpose === "Buy"
                  ? "For sale"
                  : x.purpose === "Rent"
                    ? "For rent"
                    : x.purpose}
            </div>
            <Save id={x.id} />
          </div>
          <div className="prop-info">
            <div className="between">
              <h3>
                {money(x.price)}
                {x.purpose === "Rent" ? "/mo" : ""}
              </h3>
              <Save kind="Compare" id={x.id} />
            </div>
            <Link href={"/property/" + x.slug}>
              {x.address}, {x.city}
            </Link>
            <small className="block">
              {x.type}
              {x.openAt
                ? " · Open house " +
                  new Date(x.openAt).toLocaleDateString("en-CA", {
                    timeZone: "America/Toronto",
                  })
                : ""}
            </small>
            <div className="tools">
              <BedDouble size={18} />
              {x.beds} beds <Bath size={18} />
              {x.baths} baths <Maximize size={16} />
              {x.size.toLocaleString("en-CA")} ft²
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
export function Gallery({
  photos,
  title,
}: {
  photos: string[];
  title: string;
}) {
  const [n, set] = useState(0),
    [full, toggle] = useState(false);
  return (
    <div
      className={"gallery " + (full ? "fullphoto" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <button onClick={() => toggle(!full)} aria-label="Toggle full screen">
        <img alt={title} src={photos[n]} />
      </button>
      {full && (
        <button
          aria-label="Close"
          className="round close"
          onClick={() => toggle(false)}
        >
          <X />
        </button>
      )}
      {photos.length > 1 && (
        <div className="tools">
          <button
            className="round"
            aria-label="Previous"
            onClick={() => set((n + photos.length - 1) % photos.length)}
          >
            <ChevronLeft />
          </button>
          {n + 1} / {photos.length}
          <button
            className="round"
            aria-label="Next"
            onClick={() => set((n + 1) % photos.length)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
export function Share() {
  const say = useNotice((s) => s.say);
  return (
    <button
      className="round"
      aria-label="Copy property link"
      onClick={() =>
        !navigator.clipboard
          ? say(location.href)
          : navigator.clipboard
              .writeText(location.href)
              .then(() => say("Link copied"))
              .catch(() => say(location.href))
      }
    >
      <Share2 size={18} />
    </button>
  );
}
export function MapView({ items }: { items: any[] }) {
  const [i, set] = useState(0);
  const selected = items[i] || items[0],
    address =
      selected && !selected.demo
        ? selected.address + ", " + selected.city
        : "Toronto, Ontario";
  const key = process.env.NEXT_PUBLIC_MAPS_KEY;
  const q = encodeURIComponent(address);
  return (
    <div className="map">
      {key ? (
        <iframe
          title="Location map"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={
            "https://www.google.com/maps/embed/v1/place?key=" + key + "&q=" + q
          }
        />
      ) : (
        <div className="mapcover">
          <a
            href={"https://www.google.com/maps/search/?api=1&query=" + q}
            className="gold"
            target="_blank"
            rel="noreferrer"
          >
            Open {selected && !selected.demo ? selected.city : "Toronto"} in
            Google Maps ↗
          </a>
        </div>
      )}
      {items.length > 1 && (
        <div>
          {items.map((x, j) => (
            <button key={x.id} aria-pressed={i === j} onClick={() => set(j)}>
              {x.demo ? "Demo · " : ""}
              {x.address}, {x.city} · {money(x.price)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Filters({ q }: { q: Record<string, string> }) {
  const [term, set] = useState(q.q || "");
  const { data } = useQuery({
    queryKey: ["suggest", term],
    enabled: term.length > 1,
    queryFn: () => request("suggest?q=" + encodeURIComponent(term)),
  });
  const select = (k: string, opts: string[], label: string) => (
    <label>
      {label}
      <select name={k} defaultValue={q[k]}>
        <option value="">Any</option>
        {opts.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  return (
    <form action="/properties" className="panel my-6">
      <div className="filters">
        <label>
          Search
          <input
            name="q"
            value={term}
            onChange={(e) => set(e.target.value)}
            list="cities"
            placeholder="City, street, MLS®"
          />
          <datalist id="cities">
            {[...Object.keys(cities), ...(data?.items || [])].map((x, i) => (
              <option key={i}>{x}</option>
            ))}
          </datalist>
        </label>
        {select("purpose", ["Buy", "Rent", "Pre-construction"], "Purpose")}
        {select("type", types, "Type")}
        {select("sort", ["Lowest", "Highest"], "Price order")}
        <button className="btn">Search</button>
      </div>
      <details className="mt-4">
        <summary>More filters</summary>
        <div className="filters">
          {select("city", Object.keys(cities), "City")}
          {select("status", ["Active", "Pending", "Sold", "Leased"], "Status")}
          {Object.entries({
            min: "Min price",
            max: "Max price",
            beds: "Min beds",
            baths: "Min baths",
            size: "Min ft²",
            parking: "Min spaces",
            age: "Max age",
            area: "Neighbourhood",
            postal: "Postal code",
            mls: "MLS number",
            amenities: "Amenities, comma separated",
          }).map(([k, v], i) => (
            <label key={k}>
              {v}
              <input
                type={i < 7 ? "number" : "text"}
                min="0"
                step="any"
                name={k}
                defaultValue={q[k]}
              />
            </label>
          ))}
          {[
            "garage",
            "basement",
            "furnished",
            "luxury",
            "open",
            "featured",
          ].map((k) => (
            <label className="flex items-center gap-2 capitalize" key={k}>
              <input type="checkbox" name={k} defaultChecked={!!q[k]} />
              {k === "open" ? "Open houses" : k}
            </label>
          ))}
        </div>
      </details>
    </form>
  );
}
