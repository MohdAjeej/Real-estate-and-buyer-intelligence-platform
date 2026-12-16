import { z } from "zod";
import { types } from "./data";
const short = z.string().trim().max(150).optional();
const number = z.coerce.number().finite().nonnegative().max(1e9);
const optional = z.preprocess(
  (x) => (x === "" || x == null ? undefined : x),
  number.optional(),
);
export const intake = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().email().max(254).toLowerCase(),
    phone: short,
    kind: z.enum([
      "Buyer",
      "Seller",
      "Tenant",
      "Landlord",
      "Investor",
      "Viewing",
      "Open house",
      "Pre-approval",
      "Consultation",
      "Development",
      "Contact",
    ]),
    city: short,
    address: short,
    min: optional,
    max: optional,
    type: short,
    beds: optional,
    baths: optional,
    size: optional,
    timing: short,
    mortgage: short,
    intent: short,
    when: short,
    message: z.string().max(2000).optional(),
    consent: z.boolean().refine(Boolean, "Please confirm permission to reply"),
    propertyId: z.string().uuid().optional(),
    campaign: short,
    source: short,
  })
  .refine((x) => x.min == null || x.max == null || x.min <= x.max, {
    path: ["max"],
    message: "Maximum must cover minimum",
  })
  .refine((x) => !x.when || Date.parse(x.when) > Date.now(), {
    path: ["when"],
    message: "Choose a future time",
  });
export function score(x: z.infer<typeof intake>) {
  const factors = {
    Timeline:
      x.timing === "Within 30 days"
        ? 25
        : x.timing === "1–3 months"
          ? 18
          : x.timing === "3–6 months"
            ? 10
            : 0,
    "Mortgage readiness": ["Pre-approved", "Cash"].includes(x.mortgage || "")
      ? 20
      : 0,
    Budget: x.max ? 15 : 0,
    Contactability: x.consent && x.email ? 15 : 0,
    Location: x.city ? 10 : 0,
    "Property engagement": x.propertyId ? 10 : 0,
    Consultation: x.when || x.kind === "Consultation" ? 5 : 0,
  };
  const score = Object.values(factors).reduce((a, b) => a + b, 0);
  return {
    score,
    factors,
    temperature:
      score >= 80
        ? "Hot"
        : score >= 55
          ? "Warm"
          : score >= 30
            ? "Cold"
            : "Unqualified",
  };
}
const text = z.string().trim().min(1).max(180);
const image = z
  .string()
  .max(1600)
  .refine(
    (x) => /^https:\/\/[^\s]+$/.test(x) || /^\/photos\/\d+\.webp$/.test(x),
    "Use an HTTPS image URL",
  );
export const listing = z.object({
  reference: text,
  title: text,
  address: text,
  city: text,
  area: z.string().max(100),
  postal: z.string().max(12),
  mls: short.nullable(),
  type: z.enum(types),
  purpose: z.enum(["Buy", "Rent", "Pre-construction"]),
  status: z.enum(["Active", "Pending", "Sold", "Leased", "Draft"]),
  price: number.positive(),
  beds: number.int(),
  baths: number,
  size: number.int(),
  parking: number.int(),
  age: optional,
  garage: z.boolean(),
  basement: z.boolean(),
  furnished: z.boolean(),
  featured: z.boolean(),
  luxury: z.boolean(),
  amenities: z.array(text).max(100),
  photos: z.array(image).min(1).max(25),
  description: z.string().max(6000),
  openAt: z.string().datetime().nullable(),
  detail: z.record(z.string().max(50), z.string().max(1500)),
  authorized: z.literal(true),
});
export const policy = {
  effective: "2025-01-01",
  provincial: [
    [55000, 0.005],
    [250000, 0.01],
    [400000, 0.015],
    [2000000, 0.02],
    [Infinity, 0.025],
  ],
  municipal: [
    [55000, 0.005],
    [250000, 0.01],
    [400000, 0.015],
    [2000000, 0.02],
    [3000000, 0.025],
    [4000000, 0.035],
    [5000000, 0.045],
    [10000000, 0.055],
    [20000000, 0.065],
    [Infinity, 0.075],
  ],
};
export function tax(price: number, tiers: number[][]) {
  let total = 0,
    last = 0;
  for (const [cap, rate] of tiers) {
    total += Math.max(0, Math.min(price, cap) - last) * rate;
    last = cap;
  }
  return total;
}
export function estimate(
  price: number,
  down: number,
  rate: number,
  years: number,
  monthly: number,
  rent: number,
  cost: number,
  fees: number,
  toronto: boolean,
) {
  const r = (1 + rate / 200) ** (1 / 6) - 1,
    factor = r ? r / (1 - (1 + r) ** (-12 * years)) : 1 / (years * 12);
  const mortgage = r ? (price - down) * factor : (price - down) / (years * 12),
    ontario = tax(price, policy.provincial),
    city = toronto ? tax(price, policy.municipal) : 0,
    closing = fees + city + ontario,
    flow = rent - cost - mortgage;
  return {
    mortgage,
    ontario,
    city,
    closing,
    flow,
    yield: (1200 * rent) / price,
    roi: (1200 * flow) / (down + closing),
    affordability: monthly / factor + down,
  };
}
