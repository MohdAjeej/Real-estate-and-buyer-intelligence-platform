import "dotenv/config";
import { db, site } from "../lib/db";
import { cities, types, slug, photos } from "../lib/data";
import { hash } from "bcryptjs";
async function seed() {
  await db.brokerage.upsert({
    where: { key: site },
    create: { key: site, name: "Harbour" },
    update: {},
  });
  const email = process.env.OWNER_EMAIL?.toLowerCase(),
    pw = process.env.OWNER_PASSWORD;
  if (email && pw) {
    if (pw.length < 14 || Buffer.byteLength(pw) > 72)
      throw Error("Use 14–72 bytes for the initial password");
    const existing = await db.user.findUnique({
      where: { site_email: { site, email } },
    });
    if (existing && existing.role !== "Super Admin")
      throw Error("Choose a new owner email");
    if (!existing)
      await db.user.create({
        data: {
          site,
          email,
          password: await hash(pw, 12),
          name: "Office administrator",
          role: "Super Admin",
          verified: true,
        },
      });
  }
  for (const [title, body] of Object.entries(cities)) {
    const key = slug(title);
    await db.content.upsert({
      where: { site_kind_slug: { site, kind: "Community", slug: key } },
      create: {
        site,
        kind: "Community",
        title,
        slug: key,
        body,
        published: true,
      },
      update: {},
    });
  }
  if (process.env.DEMO_MODE !== "true") return;
  for (const [i, pic] of [5, 6, 0, 3, 7, 13, 4, 9, 1, 10, 2, 12].entries()) {
    const reference = "EXAMPLE-" + i,
      city = Object.keys(cities)[i % 6],
      type = types[[0, 2, 4, 0, 5, 3][i % 6]],
      purpose = ["Buy", "Rent", "Buy", "Buy", "Buy", "Pre-construction"][i % 6];
    await db.property.upsert({
      where: { site_reference: { site, reference } },
      update: {},
      create: {
        site,
        slug: "example-" + i,
        reference,
        title: type + " in " + city,
        address: "Illustrative home " + (i + 1),
        city,
        area: "",
        postal: "",
        type,
        purpose,
        status: "Active",
        price: purpose === "Rent" ? 3200 + i * 50 : 890000 + i * 135000,
        beds: 2 + (i % 4),
        baths: 2 + (i % 3),
        size: 1100 + i * 198,
        parking: 1,
        garage: true,
        basement: false,
        furnished: false,
        luxury: i >= 6,
        featured: i < 3,
        amenities: ["Terrace", "Storage"],
        photos: [photos(pic), photos(10), photos(6)],
        description:
          "A fictional example for exploring the website. Photos are illustrative. This property is not available for sale or rent.",
        detail: {},
        demo: true,
        openAt: i === 2 ? new Date(Date.now() + 604800000) : null,
      },
    });
  }
}
seed().finally(() => db.$disconnect());
