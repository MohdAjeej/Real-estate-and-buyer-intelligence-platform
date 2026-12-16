import { redirect } from "next/navigation";
import { db, site } from "@/lib/db";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  async function stop() {
    "use server";
    if (token)
      await db.subscription.updateMany({
        where: { site, token },
        data: { enabled: false },
      });
    redirect("/unsubscribe");
  }
  const active =
    token &&
    (await db.subscription.findFirst({
      where: { site, token, enabled: true },
    }));
  return (
    <div className="wrap band">
      <h1>Communication preferences</h1>
      {active ? (
        <form action={stop}>
          <button className="btn">Unsubscribe</button>
        </form>
      ) : (
        <p>This subscription is inactive.</p>
      )}
    </div>
  );
}
