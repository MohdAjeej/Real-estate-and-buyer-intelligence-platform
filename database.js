"use strict";
const {
  randomBytes,
  randomUUID,
  createHash,
  createHmac,
  timingSafeEqual,
  scryptSync,
} = require("node:crypto");
const path = require("node:path"),
  fs = require("node:fs");
const D = require("./public/domain");
const token = () => randomBytes(32).toString("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = (password, salt) =>
  scryptSync(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
const roles = ["owner", "admin", "agent", "marketing", "analyst"];
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const makeSecret = () =>
  [...randomBytes(32)].map((n) => alphabet[n % 32]).join("");
function totp(key, step = Math.floor(Date.now() / 30000)) {
  const bits = [...key]
    .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const secret = Buffer.from(bits.match(/.{8}/g).map((s) => parseInt(s, 2)));
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", secret).update(buf).digest();
  return String(
    (hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
}
async function connect(
  directory = process.env.HARBOUR_DATA || path.resolve("data"),
  url = process.env.DATABASE_URL,
) {
  const initial = JSON.stringify({ users: [], sessions: [], db: D.empty() });
  let read, modify, close;
  if (url) {
    const pool = new (require("pg").Pool)({ connectionString: url, max: 5 });
    await pool.query(
      fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"),
    );
    await pool.query(
      "INSERT INTO harbour_v1(id,body) VALUES (1,$1) ON CONFLICT DO NOTHING",
      [initial],
    );
    read = async () =>
      (await pool.query("SELECT body FROM harbour_v1 WHERE id=1")).rows[0].body;
    modify = async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const s = (
          await client.query(
            "SELECT body FROM harbour_v1 WHERE id=1 FOR UPDATE",
          )
        ).rows[0].body;
        const out = fn(s);
        await client.query("UPDATE harbour_v1 SET body=$1 WHERE id=1", [
          JSON.stringify(s),
        ]);
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    };
    close = () => pool.end();
  } else {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const { DatabaseSync } = require("node:sqlite");
    const sql = new DatabaseSync(path.join(directory, "harbour.sqlite"));
    sql.exec(
      "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS harbour_v1(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL)",
    );
    sql.prepare("INSERT OR IGNORE INTO harbour_v1 VALUES(1,?)").run(initial);
    read = () =>
      JSON.parse(
        sql.prepare("SELECT body FROM harbour_v1 WHERE id=1").get().body,
      );
    modify = (fn) => {
      sql.exec("BEGIN IMMEDIATE");
      try {
        const s = read(),
          out = fn(s);
        sql
          .prepare("UPDATE harbour_v1 SET body=? WHERE id=1")
          .run(JSON.stringify(s));
        sql.exec("COMMIT");
        return out;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    };
    close = () => sql.close();
  }
  function current(s, raw) {
    const entry =
      raw &&
      s.sessions.find((x) => x.key === digest(raw) && x.expires > Date.now());
    const user = entry && s.users.find((x) => x.email === entry.email);
    return user ? { email: user.email, role: user.role } : null;
  }
  function provision(address, role, password, otp = null) {
    const email = D.email(address);
    D.check(
      roles.includes(role) || role === "reset" || role === "remove",
      "Unknown role",
    );
    return modify((s) => {
      const old = s.users.find((u) => u.email === email);
      if (role === "remove") {
        D.check(
          old &&
            (old.role !== "owner" ||
              s.users.filter((u) => u.role === "owner").length > 1),
          "Unknown account or last owner",
        );
        s.users = s.users.filter((u) => u !== old);
      } else {
        D.check(
          role === "reset" ? old : !old,
          "Check account or use reset for an existing user",
        );
        D.check(password.length >= 14, "Use at least 14 characters");
        const salt = token();
        const next = {
          email,
          role: old?.role || role,
          salt,
          hash: derive(password, salt).toString("hex"),
          otp,
          lastStep: 0,
        };
        if (old) Object.assign(old, next);
        else s.users.push(next);
      }
      s.sessions = s.sessions.filter((x) => x.email !== email);
      s.db.audit.unshift({
        at: new Date().toISOString(),
        actor: "Host administrator",
        action: `Account ${role} · ${email}`,
      });
    });
  }
  function login({ email, password, code }) {
    return modify((s) => {
      const u = s.users.find((x) => x.email === D.email(email));
      const hash = derive(
        String(password || "").slice(0, 512),
        u?.salt || token(),
      );
      D.check(
        u && timingSafeEqual(hash, Buffer.from(u.hash, "hex")),
        "Incorrect sign-in details",
      );
      if (u.otp) {
        const now = Math.floor(Date.now() / 30000);
        const step = [now - 1, now, now + 1].find(
          (n) => totp(u.otp, n) === String(code),
        );
        D.check(
          step && step > u.lastStep,
          "Incorrect or reused authenticator code",
        );
        u.lastStep = step;
      }
      const raw = token();
      s.sessions = s.sessions.filter((x) => x.expires > Date.now());
      s.sessions.push({
        key: digest(raw),
        email: u.email,
        expires: Date.now() + 8 * 3600000,
      });
      return { raw, user: current(s, raw) };
    });
  }
  const logout = (raw) =>
    modify((s) => {
      s.sessions = s.sessions.filter((x) => x.key !== digest(raw));
    });
  function change(action, p, actor, revision) {
    return modify((s) => {
      if (revision !== undefined && s.db.revision !== revision)
        throw Object.assign(
          Error("Workspace changed. Refresh before trying again."),
          { status: 409 },
        );
      const id = D.command(s.db, action, p, actor, randomUUID);
      return { id, db: D.view(s.db, actor) };
    });
  }
  return { read, modify, close, current, provision, login, logout, change };
}
module.exports = { connect, token, roles, makeSecret, totp };
