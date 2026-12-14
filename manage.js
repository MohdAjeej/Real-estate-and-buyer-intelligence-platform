"use strict";
process.umask(0o077);
const { connect, makeSecret, token, roles } = require("./database");
const fs = require("node:fs");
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
    } else if (cmd === "restore") {
      const snapshot = JSON.parse(fs.readFileSync(address, "utf8"));
      if (!Array.isArray(snapshot.users) || !snapshot.db?.leads)
        throw Error("Invalid snapshot");
      await db.modify((s) => {
        if (s.users.length || s.db.revision)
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
          "Usage — node manage.js owner|admin|agent|analyst|marketing|reset|remove EMAIL [--totp] or node manage.js list|backup|restore FILE",
        );
      const password = token().slice(0, 28),
        otp = args.includes("--totp") ? makeSecret() : null;
      await db.provision(address, cmd, password, otp);
      if (cmd !== "remove") {
        console.log("Save privately. Password shown only once.\\n", password);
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
