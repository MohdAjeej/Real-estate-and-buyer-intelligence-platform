import { db, visible } from "./db";
import { Prisma } from "@prisma/client";
import { cities, types } from "./data";
export function where(q: Record<string, string>): Prisma.PropertyWhereInput {
  const filters: Prisma.PropertyWhereInput[] = [];
  if (q.q) {
    const contains = q.q.trim().slice(0, 100),
      mode = "insensitive" as const;
    filters.push({
      OR: ["address", "title", "city", "postal", "area", "mls"].map((k) => ({
        [k]: { contains, mode },
      })),
    });
  }
  for (const k of ["city", "purpose", "type", "area", "postal", "mls"])
    if (q[k]) filters.push({ [k]: q[k] });
  for (const k of ["luxury", "featured", "garage", "basement", "furnished"])
    if (q[k]) filters.push({ [k]: true });
  if (q.open) filters.push({ openAt: { gte: new Date() } });
  if (q.amenities)
    filters.push({
      amenities: { hasEvery: q.amenities.split(",").map((x) => x.trim()) },
    });
  for (const k of ["min", "max", "beds", "baths", "parking", "size", "age"])
    if (q[k] && isFinite(+q[k]))
      filters.push({
        [k === "min" || k === "max" ? "price" : k]: {
          [k === "max" || k === "age" ? "lte" : "gte"]: Math.min(
            1e9,
            Math.max(0, +q[k]),
          ),
        },
      });
  return {
    ...visible,
    ...(["Sold", "Leased", "Pending"].includes(q.status)
      ? { status: q.status }
      : {}),
    AND: filters,
  };
}
export async function search(q: Record<string, string>, size = 12) {
  const filter = where(q),
    page = Math.min(9999, Math.max(1, parseInt(q.page) || 1));
  const [total, rows] = await db.$transaction([
    db.property.count({ where: filter }),
    db.property.findMany({
      where: filter,
      omit: { ownerId: true, agentId: true, site: true },
      take: size,
      skip: (page - 1) * size,
      orderBy:
        q.sort === "Lowest"
          ? [{ price: "asc" }, { id: "asc" }]
          : q.sort === "Highest"
            ? [{ price: "desc" }, { id: "asc" }]
            : [{ created: "desc" }, { id: "asc" }],
    }),
  ]);
  return { total, page, rows };
}
export function extract(input: string) {
  const s = input
    .toLowerCase()
    .replaceAll(",", "")
    .replace(/\b(one|two|three|four|five|six)\b/g, (m) =>
      String(["", "one", "two", "three", "four", "five", "six"].indexOf(m)),
    );
  const price = s.match(
    /(?:\$|under |below |up to |moins de |budget )\s*([\d.]+)\s*(million|k|m)?/i,
  );
  const q: Record<string, string> = {};
  if (price)
    q.max = String(
      Math.round(
        Number(price[1]) * (price[2] === "k" ? 1000 : price[2] ? 1e6 : 1),
      ),
    );
  const beds = s.match(/(\d+)[- ]*(?:bed|br|chambre)/);
  if (beds) q.beds = beds[1];
  for (const city of Object.keys(cities))
    if (s.includes(city.toLowerCase())) q.city = city;
  const type = [...types]
    .sort((a, b) => b.length - a.length)
    .find((x) => s.includes(x.toLowerCase()));
  if (type) q.type = type;
  if (/rent|lease|louer/.test(s)) q.purpose = "Rent";
  return q;
}
