// Runs a throwaway local Postgres for recording the tutorial videos (never the live database).
// usage: node db.mjs [--fresh]     --fresh deletes the previous training data first
// Stays running until Ctrl+C. Connection: postgresql://postgres:training@localhost:5433/realty_training
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./.pg", import.meta.url));
if (process.argv.includes("--fresh") && existsSync(dir)) rmSync(dir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "training", port: 5433, persistent: true,
  // UTF-8 like the live database (Neon). Windows would otherwise default to WIN1252 and reject characters such as "→".
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
if (!existsSync(dir)) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase("realty_training");
} catch {
  /* already exists */
}
console.log("READY postgresql://postgres:training@localhost:5433/realty_training");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
