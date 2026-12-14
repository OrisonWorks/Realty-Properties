// Records the tutorial videos.
// usage: node record.mjs [CODE ...]       e.g. node record.mjs T01 T02   (no codes = all)
// Needs: the app running against the training database (see README.md), ffmpeg on PATH.
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { launch, record, sessionFor } from "./lib.mjs";
import commonTenant from "./tutorials-common-tenant.mjs";

const base = process.env.TRAINING_BASE_URL ?? "http://localhost:3200";
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const outDir = here("./videos");
const tmpDir = here("./.recordings");

const extra = [];
for (const f of ["./tutorials-manager.mjs", "./tutorials-admin.mjs"]) if (existsSync(here(f))) extra.push(...(await import(f)).default);
const all = [...commonTenant, ...extra];

const LOGINS = {
  tenant: ["abc@abcretail.co.zm", "Password123!"],
  manager: ["manager@realtyprojectsales.co.zm", "Password123!"],
  admin: ["admin@realtyprojectsales.co.zm", "Password123!"],
};

const want = process.argv.slice(2);
const list = want.length ? all.filter((t) => want.includes(t.code)) : all;
if (!list.length) throw new Error(`No tutorials match ${want.join(", ")}`);

const browser = await launch();
const manifestPath = here("./videos/index.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
let failed = 0;
for (const tut of list) {
  try {
    const cookies = tut.role ? await sessionFor(browser, base, ...LOGINS[tut.role]) : [];
    const { out } = await record(browser, tut, { base, outDir, tmpDir, cookies });
    const secs = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString().trim());
    manifest[tut.code] = { code: tut.code, title: tut.title, summary: tut.summary, role: tut.role ?? "everyone", file: out.split(/[\\/]/).pop(), seconds: Math.round(secs) };
    console.log(`${tut.code} ok  ${Math.round(secs)}s  ${out.split(/[\\/]/).pop()}`);
  } catch (e) {
    failed++;
    console.log(`${tut.code} FAILED: ${String(e.message).split("\n")[0]}`);
  }
}
await browser.close();
writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2));
process.exit(failed ? 1 : 0);
