import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
function docker(args, message, silent = false) {
  const result = spawnSync("docker", args, {
    stdio: silent ? "ignore" : "inherit",
  });
  if (result.status !== 0) {
    console.error(message);
    process.exit(1);
  }
}
docker(
  ["compose", "version"],
  "Install Docker Desktop with Compose v2, then try again.",
);
docker(
  ["info"],
  "Open Docker Desktop, wait for it to start, then try again.",
  true,
);
await import("./setup.mjs");
const settings = readFileSync(".env", "utf8");
if (
  !/^AUTH_URL=http:\/\/localhost:3000\s*$/m.test(settings) ||
  !/^DEMO_MODE=true\s*$/m.test(settings)
) {
  console.error(
    "This launcher is for the local demo. See README.md for a configured server.",
  );
  process.exit(1);
}
docker(
  ["compose", "config", "--quiet"],
  "Check your local .env file. See README.md.",
);
console.log(
  "Starting Harbour on http://localhost:3000. The first build can take a few minutes.",
);
docker(
  ["compose", "up", "--build", "-d"],
  "Check Docker and make sure port 3000 is free. Run docker compose logs init app for details.",
);
for (let i = 0; i < 90; i++) {
  try {
    const res = await fetch("http://localhost:3000/api/v1/preferences", {
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok && Array.isArray((await res.json()).rows)) {
      console.log("Harbour is ready at http://localhost:3000");
      process.exit(0);
    }
  } catch {}
  await sleep(1500);
}
console.error(
  "Harbour has not started yet. Run docker compose logs init app to check it.",
);
process.exit(1);
