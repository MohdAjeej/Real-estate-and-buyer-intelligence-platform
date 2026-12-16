import test from "node:test";
import assert from "node:assert/strict";
const origin = process.env.TEST_ORIGIN;
const call = (path: string, data?: unknown, source = origin!) =>
  fetch(
    origin + "/api/v1/" + path,
    data
      ? {
          method: "POST",
          headers: { Origin: source, "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
test("public HTTP smoke and access boundaries", { skip: !origin }, async () => {
  for (const path of [
    "",
    "/buy",
    "/sell",
    "/properties",
    "/calculator",
    "/communities/toronto",
    "/login",
    "/sitemap.xml",
    "/robots.txt",
  ])
    assert.equal((await fetch(origin + path)).status, 200, path);
  assert.equal((await call("openapi")).status, 200);
  assert.equal((await call("properties")).status, 200);
  assert.equal((await call("export")).status, 404);
  assert.equal((await call("preferences", { kind: "Saved" })).status, 401);
  assert.equal((await call("leads", { consent: false })).status, 422);
  assert.equal((await call("leads", {}, "https://other.invalid")).status, 400);
  const result = await call("chat", {
    thread: crypto.randomUUID(),
    q: "two bed condo in Toronto under $800k",
  });
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.ok(body.text.includes("Toronto"));
  assert.ok(
    body.rows.every(
      (x: any) =>
        x.city === "Toronto" && x.beds >= 2 && Number(x.price) <= 800000,
    ),
  );
});
