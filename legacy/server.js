"use strict";
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const D = require("./public/domain");
const { connect } = require("./database");
const service = require("./services");
const workbook = require("./report");
const assets = [
  "app.js",
  "csv.js",
  "domain.js",
  "styles.css",
  "mark.svg",
  "toronto.svg",
];
const mime = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
};
function insist(ok, status, message) {
  if (!ok) throw Object.assign(Error(message), { status });
}
async function body(req) {
  insist(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    415,
    "Expected JSON",
  );
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    insist(size <= 512000, 413, "Request is too large");
    chunks.push(chunk);
  }
  const p = JSON.parse(Buffer.concat(chunks).toString());
  insist(
    p && typeof p === "object" && !Array.isArray(p),
    400,
    "Invalid request",
  );
  return p;
}
function createServer(store, publicOrigin = process.env.PUBLIC_ORIGIN) {
  const attempts = new Map();
  const secure = publicOrigin?.startsWith("https://");
  const cookie = secure ? "__Host-harbour" : "harbour";
  const cookieValue = (v) =>
    `${cookie}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${v ? 28800 : 0}${secure ? "; Secure" : ""}`;
  function limit(key, max, minutes) {
    const now = Date.now();
    for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
    if (!attempts.has(key))
      attempts.set(key, { until: now + minutes * 60000, count: 0 });
    insist(
      ++attempts.get(key).count <= max,
      429,
      "Too many requests. Try again later.",
    );
  }
  return http.createServer(
    { requestTimeout: 20000, headersTimeout: 15000 },
    async (req, res) => {
      const send = (status, p) => {
        res.writeHead(status, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(JSON.stringify(p));
      };
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()",
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self'",
      );
      try {
        const route = new URL(req.url, "http://localhost").pathname;
        const raw =
          (req.headers.cookie || "")
            .split(/;\s*/)
            .find((s) => s.startsWith(cookie + "="))
            ?.slice(cookie.length + 1) || "";
        const ip = req.socket.remoteAddress;
        if (req.method === "GET") {
          const file = ["/", "/admin", "/demo", "/index.html"].includes(route)
            ? "index.html"
            : assets.includes(route.slice(8)) && route.startsWith("/public/")
              ? route.slice(1)
              : null;
          if (file) {
            const contents = fs.readFileSync(path.join(__dirname, file));
            res.writeHead(200, {
              "Content-Type": mime[file.split(".").pop()] + "; charset=utf-8",
            });
            return res.end(contents);
          }
          const s = await store.read(),
            user = store.current(s, raw),
            { db } = s;
          if (route === "/api/v1/health/ready") return send(200, { ok: true });
          if (route === "/api/session")
            return send(200, {
              user,
              ai: service.ready(),
              whatsapp: /^\d{8,15}$/.test(process.env.WHATSAPP_NUMBER || "")
                ? process.env.WHATSAPP_NUMBER
                : null,
            });
          if (route === "/api/public")
            return send(200, {
              listings: db.listings.filter((l) => l.active),
              posts: db.posts.filter((x) => x.published),
              signals: db.signals,
            });
          if (route === "/api/workspace") {
            insist(user, 401, "Sign in first");
            return send(200, { db: D.view(db, user) });
          }
          if (route === "/api/export.xlsx") {
            insist(D.admin(user), 403, "Administrator required");
            const data = workbook(db);
            res.writeHead(200, {
              "Content-Type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "Content-Disposition": 'attachment; filename="harbour.xlsx"',
            });
            return res.end(data);
          }
          return send(404, { error: "Not found" });
        }
        insist(req.method === "POST", 405, "Unsupported method");
        if (!publicOrigin)
          insist(
            /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host),
            403,
            "Set PUBLIC_ORIGIN for this host",
          );
        insist(
          req.headers.origin ===
            (publicOrigin || "http://" + req.headers.host) &&
            req.headers["x-harbour"] === "1",
          403,
          "Open Harbour at its configured address",
        );
        const p = await body(req);
        if (route === "/api/inquiries") {
          limit("intake:" + ip, 40, 30);
          if (!p.website)
            await store.change("inquiry", p, {
              role: "public",
              email: "Website",
            });
          return send(202, { accepted: true });
        }
        if (route === "/api/chat") {
          limit("chat:" + ip, 80, 10);
          return send(
            200,
            service.chat(p.text, (await store.read()).db.listings),
          );
        }
        if (route === "/api/login") {
          limit("login:" + ip, 20, 15);
          limit("account:" + D.email(p.email), 8, 15);
          const { raw: key, user } = await store.login(p);
          res.setHeader("Set-Cookie", cookieValue(key));
          return send(200, { user });
        }
        if (route === "/api/logout") {
          await store.logout(raw);
          res.setHeader("Set-Cookie", cookieValue(""));
          return send(200, { ok: true });
        }
        const s = await store.read(),
          user = store.current(s, raw);
        insist(user, 401, "Sign in again");
        if (route === "/api/commands") {
          insist(
            [
              "create",
              "edit",
              "import",
              "consent",
              "stage",
              "task",
              "toggle",
              "note",
              "delete",
              "listing",
              "availability",
              "review",
              "shortlist",
              "configure",
              "post",
              "publish",
            ].includes(p.action),
            400,
            "Unknown command",
          );
          insist(
            Number.isInteger(p.revision) &&
              p.data &&
              typeof p.data === "object",
            400,
            "Reload your workspace",
          );
          return send(
            200,
            await store.change(p.action, p.data, user, p.revision),
          );
        }
        if (route === "/api/analyse") {
          limit("ai:" + user.email, 20, 60);
          return send(
            200,
            await service.analyse(
              D.get(D.view(s.db, user).leads, p.id),
              s.db.listings,
            ),
          );
        }
        if (route === "/api/draft") {
          insist(D.editor(user), 403, "Content permission required");
          limit("ai:" + user.email, 20, 60);
          const area = D.areas.includes(p.area) ? p.area : "Toronto";
          return send(
            200,
            await service.generate(
              "Draft an educational Toronto home shopping post with a viewing checklist. Avoid unsupported local claims.",
              { area },
              `Touring in ${area}? Check travel times, review monthly costs and ask about major repairs before choosing a home.`,
            ),
          );
        }
        if (route === "/api/refresh") {
          insist(user.role === "owner", 403, "Owner required");
          limit("source:" + p.kind, 4, 60);
          await service.collect(store, p.kind);
          return send(200, { ok: true });
        }
        return send(404, { error: "Not found" });
      } catch (e) {
        if (e.code || e instanceof TypeError)
          return send(500, { error: "Could not process the request" });
        send(e.status || 400, {
          error: e instanceof SyntaxError ? "Invalid JSON" : e.message,
        });
      }
    },
  );
}
async function main() {
  process.umask(0o077);
  const host = process.env.HOST || "127.0.0.1",
    port = Number(process.env.PORT || 3000);
  if (host !== "127.0.0.1" && !process.env.PUBLIC_ORIGIN)
    throw Error("Set PUBLIC_ORIGIN before binding to a network");
  const store = await connect(),
    server = createServer(store);
  server.listen(port, host, () =>
    console.log(
      "Harbour running at",
      process.env.PUBLIC_ORIGIN || `http://${host}:${port}`,
    ),
  );
  const timer = setInterval(
    () =>
      service.work(store).catch(() => console.error("Follow-up check failed")),
    3600000,
  );
  timer.unref();
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(async () => {
        clearInterval(timer);
        await store.close();
      }),
    );
}
if (require.main === module)
  main().catch(() => {
    console.error(
      "Startup failed. Check PostgreSQL (DATABASE_URL or PGHOST, PGDATABASE and PGUSER) and PUBLIC_ORIGIN.",
    );
    process.exitCode = 1;
  });
module.exports = { createServer };
