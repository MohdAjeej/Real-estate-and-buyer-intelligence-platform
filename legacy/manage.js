"use strict";
process.umask(0o077);
const { connect, makeSecret, token, roles } = require("./database");
const fs = require("node:fs");
function readLegacy(filename) {
  if (!filename) throw Error("Specify the path to the old harbour.sqlite");
  // This one-time importer never creates or writes to a legacy database.
  const { DatabaseSync } = require("node:sqlite");
  const legacy = new DatabaseSync(filename, { readOnly: true });
  try {
    const row = legacy.prepare("SELECT body FROM harbour_v1 WHERE id=1").get();
    if (!row) throw Error("Empty legacy database");
    return JSON.parse(row.body);
  } finally {
    legacy.close();
  }
}
async function main() {
  const [cmd, address, ...args] = process.argv.slice(2);
  const db = await connect();
  try {
    if (cmd === "backup") {
      const state = await db.read();
      state.sessions = [];
      fs.mkdirSync("backups", { recursive: true, mode: 0o700 });
      const name = `backups/harbour-${Date.now()}.json`;
      fs.writeFileSync(name, JSON.stringify(state), {
        mode: 0o600,
        flag: "wx",
      });
      console.log("Private snapshot saved in", name);
    } else if (cmd === "restore" || cmd === "import-sqlite") {
      const snapshot =
        cmd === "import-sqlite"
          ? readLegacy(address)
          : JSON.parse(fs.readFileSync(address, "utf8"));
      const empty = require("./public/domain").empty();
      if (
        !Array.isArray(snapshot.users) ||
        !Number.isInteger(snapshot.db?.revision) ||
        !Object.keys(empty)
          .filter((k) => Array.isArray(empty[k]))
          .every((k) => Array.isArray(snapshot.db[k]))
      )
        throw Error("Invalid Harbour snapshot");
      await db.modify((s) => {
        if (
          s.users.length ||
          s.sessions.length ||
          s.db.revision ||
          Object.values(s.db).some((v) => Array.isArray(v) && v.length)
        )
          throw Error("Restore into an empty database only");
        Object.assign(s, {
          db: snapshot.db,
          users: snapshot.users,
          sessions: [],
        });
      });
      console.log("Snapshot loaded");
    } else if (cmd === "list")
      console.table(
        (await db.read()).users.map((x) => ({
          email: x.email,
          role: x.role,
          mfa: !!x.otp,
        })),
      );
    else {
      if (!address || ![...roles, "reset", "remove"].includes(cmd))
        throw Error(
          "Usage — node manage.js owner|admin|agent|analyst|marketing|reset|remove EMAIL [--totp] or node manage.js list|backup|restore FILE|import-sqlite FILE",
        );
      const password = token().slice(0, 28),
        otp = args.includes("--totp") ? makeSecret() : null;
      await db.provision(address, cmd, password, otp);
      if (cmd !== "remove") {
        console.log("Save privately. Password shown only once.\n", password);
        if (otp)
          console.log(
            "Authenticator setup key (time-based, 6 digits, 30s)",
            otp,
          );
      } else console.log("Account and sessions removed");
    }
  } finally {
    await db.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
