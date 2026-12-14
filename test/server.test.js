"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { connect, makeSecret, totp, token } = require("../database");
const { createServer } = require("../server");
const { collect } = require("../services");
const CSV = require("../public/csv");
test("sign-in, cross-origin protection, imports, roles, version conflicts, intake and persistence", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harbour-"));
  const store = await connect(dir, ""),
    server = createServer(store, "");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const email = "owner@example.invalid",
    password = token();
  await store.provision(email, "owner", password);
  await store.provision("agent@example.invalid", "agent", password);
  server.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  let cookie = "";
  const get = (p) => fetch(base + p, { headers: { cookie } });
  const post = (p, body, origin = base) =>
    fetch(base + "/api/" + p, {
      method: "POST",
      headers: {
        cookie,
        origin,
        "x-harbour": "1",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  for (const p of ["/data/harbour.sqlite", "/server.js", "/.env"])
    assert.equal((await get(p)).status, 404);
  assert.equal((await get("/api/workspace")).status, 401);
  assert.equal(
    (await post("login", { email, password }, "https://other.invalid")).status,
    403,
  );
  const buyer = { email: "buyer@example.invalid", consent: true, intent: true };
  assert.equal((await post("inquiries", buyer)).status, 202);
  const login = await post("login", { email, password });
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie"), /HttpOnly/);
  cookie = login.headers.get("set-cookie").split(";")[0];
  const { db } = await (await get("/api/workspace")).json();
  const id = db.leads[0].id;
  const edit = {
    action: "stage",
    revision: db.revision,
    data: { id, stage: "Qualification" },
  };
  assert.equal((await post("commands", edit)).status, 200);
  assert.equal((await post("commands", edit)).status, 409);
  assert.equal(
    (
      await post("commands", {
        action: "import",
        revision: 2,
        data: { rows: [{ email: "new@example.invalid" }, buyer] },
      })
    ).status,
    400,
  );
  const disk = await connect(dir, "");
  assert.equal(disk.read().db.leads.length, 1);
  assert.equal(disk.read().db.leads[0].stage, "Qualification");
  await disk.close();
  assert.equal((await get("/api/export.xlsx")).status, 200);
  await post("logout", {});
  assert.equal((await get("/api/workspace")).status, 401);
  const agent = await post("login", {
    email: "agent@example.invalid",
    password,
  });
  cookie = agent.headers.get("set-cookie").split(";")[0];
  assert.equal((await get("/api/export.xlsx")).status, 403);
  assert.equal((await (await get("/api/workspace")).json()).db.leads.length, 0);
  const otp = makeSecret();
  await store.provision("mfa@example.invalid", "admin", password, otp);
  const input = { email: "mfa@example.invalid", password, code: totp(otp) };
  assert.ok(store.login(input).raw);
  assert.throws(() => store.login(input));
  await collect(store, "market", async () =>
    Response.json({
      observations: [{ d: "2026-01-01", V39079: { v: "3.00" } }],
    }),
  );
  assert.equal(store.read().db.signals.length, 1);
  assert.equal(store.read().db.leads.length, 1);
});
test("CSV formula escaping and quoting", () => {
  const row = {
    name: 'Test, "Buyer"',
    phone: "+1 416 555 0100",
    email: "test@example.invalid",
  };
  const csv = CSV.encode([row]);
  assert.ok(csv.includes("'+1"));
  assert.equal(CSV.parse(csv)[0].name, row.name);
  assert.equal(CSV.parse(csv)[0].phone, row.phone);
});
