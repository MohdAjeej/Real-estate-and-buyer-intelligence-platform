// Generate a local demo configuration only. Existing settings are never replaced.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const path = new URL(".env", import.meta.url);
if (existsSync(path)) {
  console.log("Your existing .env was left unchanged.");
} else {
  const secret = () => randomBytes(32).toString("hex");
  const initial = {
    POSTGRES_PASSWORD: secret(),
    AUTH_SECRET: secret(),
    OWNER_EMAIL: "owner@example.invalid",
    OWNER_PASSWORD: secret(),
    DEMO_MODE: "true",
  };
  const template = readFileSync(
    new URL(".env.example", import.meta.url),
    "utf8",
  );
  const env = template
    .replace(/^([A-Z_]+)=(.*)$/gm, (line, key) =>
      Object.hasOwn(initial, key) ? key + "=" + initial[key] : line,
    )
    .replace("CHANGE_ME", initial.POSTGRES_PASSWORD);
  writeFileSync(path, env, { flag: "wx", mode: 0o600 });
  console.log(
    "Private .env generated. Use OWNER_EMAIL and OWNER_PASSWORD from that file to sign in. Do not share it.",
  );
}
console.log(
  "Run docker compose up --build -d and open http://localhost:3000 once the app is healthy.",
);
