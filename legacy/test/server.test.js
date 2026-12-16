"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const {
  connect,
  makeSecret,
  totp,
  token,
  databaseConfig,
} = require("../database");
const { createServer } = require("../server");
const { collect } = require("../services");
const CSV = require("../public/csv");
const { Pool } = require("pg");
const { randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const skip = process.env.TEST_DATABASE_URL
  ? false
  : "Set TEST_DATABASE_URL to run PostgreSQL tests";
async function isolated(t) {
  const schema = "harbour_test_" + randomUUID().replaceAll("-", "");
  const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const url = new URL(process.env.TEST_DATABASE_URL);
  url.searchParams.set("options", "-c search_path=" + schema);
  const stores = [];
  try {
    await admin.query("CREATE SCHEMA " + schema);
  } catch (err) {
    await admin.end();
    throw err;
  }
  t.after(async () => {
    try {
      await Promise.all(stores.map((s) => s.close()));
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await admin.end();
    }
  });
  return {
    async open() {
      const store = await connect({ connectionString: url.href });
      stores.push(store);
      return store;
    },
    run(...args) {
      return execFileSync(process.execPath, args, {
        env: { ...process.env, DATABASE_URL: url.href },
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
      });
    },
  };
}
test("PostgreSQL configuration never falls back to a local file", () => {
  assert.throws(() => databaseConfig({}), /PostgreSQL/);
  assert.throws(
    () => databaseConfig({ DATABASE_URL: "file:harbour.sqlite" }),
    /PostgreSQL/,
  );
  assert.deepEqual(
    databaseConfig({ PGHOST: "db", PGDATABASE: "harbour", PGUSER: "app" }),
    { host: "db", database: "harbour", user: "app" },
  );
  assert.equal(
    databaseConfig({ DATABASE_URL: "postgresql://localhost/harbour" })
      .connectionString,
    "postgresql://localhost/harbour",
  );
});
test(
  "concurrent initializers, writes and conflicting revisions",
  { skip },
  async (t) => {
    const fixture = await isolated(t);
    const [a, b] = await Promise.all([fixture.open(), fixture.open()]);
    const sender = { role: "public", email: "Website" };
    await Promise.all(
      [a, b].map((s, i) =>
        s.change(
          "inquiry",
          { email: "buyer" + i + "@example.invalid", consent: true },
          sender,
        ),
      ),
    );
    const { db } = await a.read();
    assert.equal(db.leads.length, 2);
    assert.equal(db.revision, 2);
    const owner = { role: "owner", email: "test@example.invalid" };
    const changes = await Promise.allSettled(
      [a, b].map((s) =>
        s.change("note", { id: db.leads[0].id, text: "Test" }, owner, 2),
      ),
    );
    assert.equal(changes.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(
      changes.find((x) => x.status === "rejected").reason.status,
      409,
    );
    assert.equal((await b.read()).db.revision, 3);
  },
);
test(
  "read-only legacy import, session invalidation and worker access",
  { skip },
  async (t) => {
    const fixture = await isolated(t);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "harbour-legacy-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, "harbour.sqlite");
    const legacy = new (require("node:sqlite").DatabaseSync)(file);
    const D = require("../public/domain"),
      db = D.empty();
    D.command(
      db,
      "inquiry",
      { email: "legacy@example.invalid", consent: true },
      { email: "Website", role: "public" },
      randomUUID,
    );
    legacy.exec(
      "CREATE TABLE harbour_v1 (id INTEGER PRIMARY KEY, body TEXT NOT NULL)",
    );
    legacy
      .prepare("INSERT INTO harbour_v1 VALUES (1,?)")
      .run(JSON.stringify({ users: [], sessions: [{ key: "old" }], db }));
    legacy.close();
    const before = fs.readFileSync(file);
    fixture.run("manage.js", "import-sqlite", file);
    assert.throws(
      () => fixture.run("manage.js", "import-sqlite", file),
      /empty database/,
    );
    assert.deepEqual(fs.readFileSync(file), before);
    fixture.run("worker.js");
    const result = await (await fixture.open()).read();
    assert.equal(result.db.leads[0].email, "legacy@example.invalid");
    assert.deepEqual(result.sessions, []);
  },
);
test(
  "sign-in, cross-origin protection, imports, roles, version conflicts, intake and persistence",
  { skip },
  async (t) => {
    const fixture = await isolated(t);
    const store = await fixture.open(),
      server = createServer(store, "");
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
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
      (await post("login", { email, password }, "https://other.invalid"))
        .status,
      403,
    );
    const buyer = {
      email: "buyer@example.invalid",
      consent: true,
      intent: true,
    };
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
    const disk = await fixture.open();
    assert.equal((await disk.read()).db.leads.length, 1);
    assert.equal((await disk.read()).db.leads[0].stage, "Qualification");

    assert.equal((await get("/api/export.xlsx")).status, 200);
    await post("logout", {});
    assert.equal((await get("/api/workspace")).status, 401);
    const agent = await post("login", {
      email: "agent@example.invalid",
      password,
    });
    cookie = agent.headers.get("set-cookie").split(";")[0];
    assert.equal((await get("/api/export.xlsx")).status, 403);
    assert.equal(
      (await (await get("/api/workspace")).json()).db.leads.length,
      0,
    );
    const otp = makeSecret();
    await store.provision("mfa@example.invalid", "admin", password, otp);
    const input = { email: "mfa@example.invalid", password, code: totp(otp) };
    assert.ok((await store.login(input)).raw);
    await assert.rejects(store.login(input), /authenticator/);
    await collect(store, "market", async () =>
      Response.json({
        observations: [{ d: "2026-01-01", V39079: { v: "3.00" } }],
      }),
    );
    assert.equal((await store.read()).db.signals.length, 1);
    assert.equal((await store.read()).db.leads.length, 1);
  },
);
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
