import "./tailwind.css";
import "./globals.css";
import { Header, Client } from "@/components/site";
import { current } from "@/auth";
import { db, site, origin } from "@/lib/db";
import { Tracking } from "@/components/tracking";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = {
  metadataBase: new URL(origin),
  verification: { google: process.env.SEARCH_CONSOLE_ID },
  title: {
    default: "Harbour | Greater Toronto Real Estate",
    template: "%s | Harbour",
  },
  description:
    "Search real estate, explore neighbourhoods and plan your next move in Greater Toronto.",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, brand] = await Promise.all([
    current(),
    db.brokerage.findUnique({ where: { key: site } }),
  ]);
  return (
    <html lang="en-CA">
      <body>
        <Client key={user?.id || "guest"}>
          <Header user={!!user} brand={brand?.name || "Harbour"} />
          <main>{children}</main>
          <footer>
            <div className="wrap">
              <div>
                <h2>{brand?.name || "Harbour"}</h2>
                <p>Toronto & the Greater Toronto Area</p>
              </div>
              <div>
                {[
                  "Buy",
                  "Sell",
                  "Rent",
                  "Properties",
                  "Luxury",
                  "Pre-construction",
                  "Open houses",
                ].map((t) => (
                  <Link key={t} href={"/" + t.toLowerCase().replace(" ", "-")}>
                    {t}
                  </Link>
                ))}
              </div>
              <div>
                {[
                  "Communities",
                  "Insights",
                  "Calculator",
                  "Agents",
                  "Blog",
                  "About",
                  "Contact",
                  "Consultation",
                  "Privacy",
                  "Terms",
                ].map((t) => (
                  <Link key={t} href={"/" + t.toLowerCase()}>
                    {t}
                  </Link>
                ))}
              </div>
            </div>
          </footer>
          <Tracking />
        </Client>
      </body>
    </html>
  );
}
