// Tutorial-video helpers: captions, a visible pointer, title/end cards, and recording to MP4.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

/** Read-only lookups in the TRAINING database (ids for start pages). Refuses anything but localhost. */
const TRAINING_DB = process.env.TRAINING_DATABASE_URL ?? "postgresql://postgres:training@localhost:5433/realty_training";
if (new URL(TRAINING_DB).hostname !== "localhost") throw new Error("Tutorials only run against a local training database");
let prisma;
export function db() {
  if (!prisma) {
    const { PrismaClient } = createRequire(import.meta.url)("../node_modules/@prisma/client");
    prisma = new PrismaClient({ datasourceUrl: TRAINING_DB });
  }
  return prisma;
}

export const SIZE = { width: 1280, height: 720 };

/** Injected into every page: caption bar, pointer, title card. State survives page loads via sessionStorage. */
const OVERLAY = () => {
  const css = `
  #tut-cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1040px;z-index:2147483646;
    background:rgba(11,42,122,.94);color:#fff;font:600 19px/1.4 system-ui,Segoe UI,sans-serif;padding:12px 22px;border-radius:12px;
    box-shadow:0 8px 30px rgba(0,0,0,.35);text-align:center;transition:opacity .25s,top .3s,bottom .3s;pointer-events:none}
  #tut-cap.top{bottom:auto;top:76px}
  #tut-cap:empty{opacity:0}
  #tut-cap small{display:block;font-weight:500;font-size:13px;opacity:.8;letter-spacing:.04em;text-transform:uppercase;margin-bottom:2px}
  #tut-ptr{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
    transition:transform .55s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
  #tut-ring{position:fixed;z-index:2147483645;pointer-events:none;border:3px solid #c8102e;border-radius:10px;
    box-shadow:0 0 0 6px rgba(200,16,46,.18);transition:opacity .2s;opacity:0}
  .tut-click{position:fixed;z-index:2147483646;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;
    background:rgba(200,16,46,.35);pointer-events:none;animation:tutp .5s ease-out forwards}
  @keyframes tutp{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}
  #tut-card{position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;
    background:linear-gradient(135deg,#0b2a7a 0%,#13379c 60%,#0b2a7a 100%);color:#fff;font-family:system-ui,Segoe UI,sans-serif;text-align:center}
  #tut-card .brand{font:700 18px/1 Georgia,serif;letter-spacing:.06em;opacity:.9}
  #tut-card .bar{width:160px;height:4px;margin:18px 0;background:linear-gradient(90deg,#fff 0 60%,#c8102e 60%)}
  #tut-card h1{font:700 44px/1.15 system-ui,Segoe UI,sans-serif;margin:0 40px;max-width:1000px}
  #tut-card p{font:400 21px/1.4 system-ui,Segoe UI,sans-serif;opacity:.9;margin:14px 40px 0;max-width:900px}
  #tut-card .code{margin-top:26px;font:600 14px/1 system-ui;letter-spacing:.12em;opacity:.75}`;
  const ensure = () => {
    if (!document.body || document.getElementById("tut-cap")) return;
    const st = document.createElement("style");
    st.textContent = css;
    document.head.appendChild(st);
    const cap = document.createElement("div");
    cap.id = "tut-cap";
    document.body.appendChild(cap);
    const ring = document.createElement("div");
    ring.id = "tut-ring";
    document.body.appendChild(ring);
    const ptr = document.createElement("div");
    ptr.id = "tut-ptr";
    ptr.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.6L21 10.8z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(ptr);
    const pos = JSON.parse(sessionStorage.getItem("tut-ptr") || "[640,360]");
    ptr.style.transition = "none";
    ptr.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
    requestAnimationFrame(() => (ptr.style.transition = ""));
    window.__tutSetCap(sessionStorage.getItem("tut-cap") || "", sessionStorage.getItem("tut-step") || "");
  };
  window.__tutSetCap = (text, step) => {
    sessionStorage.setItem("tut-cap", text);
    sessionStorage.setItem("tut-step", step || "");
    const cap = document.getElementById("tut-cap");
    if (!cap) return;
    cap.innerHTML = "";
    if (!text) return;
    if (step) {
      const s = document.createElement("small");
      s.textContent = step;
      cap.appendChild(s);
    }
    cap.appendChild(document.createTextNode(text));
  };
  window.__tutMove = (x, y) => {
    sessionStorage.setItem("tut-ptr", JSON.stringify([x, y]));
    const p = document.getElementById("tut-ptr");
    if (p) p.style.transform = `translate(${x}px,${y}px)`;
  };
  window.__tutCapTop = (on) => document.getElementById("tut-cap")?.classList.toggle("top", !!on);
  window.__tutRing = (r) => {
    const ring = document.getElementById("tut-ring");
    if (!ring) return;
    if (!r) return void (ring.style.opacity = "0");
    Object.assign(ring.style, { left: r.x - 5 + "px", top: r.y - 5 + "px", width: r.w + 10 + "px", height: r.h + 10 + "px", opacity: "1" });
  };
  window.__tutClick = (x, y) => {
    const d = document.createElement("div");
    d.className = "tut-click";
    d.style.left = x + "px";
    d.style.top = y + "px";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 600);
  };
  window.__tutCard = (html) => {
    document.getElementById("tut-card")?.remove();
    if (!html) return;
    const c = document.createElement("div");
    c.id = "tut-card";
    c.innerHTML = html;
    document.body.appendChild(c);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensure);
  else ensure();
  new MutationObserver(ensure).observe(document, { childList: true, subtree: true });
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The object each tutorial script receives. */
function makeTutor(page, base) {
  let step = 0;
  const t = {
    page,
    base,
    wait,
    /** Show a caption and leave time to read it. */
    async say(text, { ms, numbered = true } = {}) {
      if (numbered) step++;
      await page.evaluate(([x, s]) => window.__tutSetCap?.(x, s), [text, numbered ? `Step ${step}` : ""]);
      await wait(ms ?? Math.max(2400, 1200 + text.length * 42));
    },
    async note(text, opts = {}) {
      return t.say(text, { numbered: false, ...opts });
    },
    async clearCaption() {
      await page.evaluate(() => window.__tutSetCap?.("", ""));
    },
    async card(title, sub = "", code = "", ms = 3200) {
      const html = `<div class="brand">REALTY PROJECT SALES</div><div class="bar"></div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}${code ? `<div class="code">${esc(code)}</div>` : ""}`;
      await page.evaluate((h) => window.__tutCard?.(h), html);
      await wait(ms);
      await page.evaluate(() => window.__tutCard?.(""));
      await wait(300);
    },
    async goto(path) {
      await page.goto(base + path, { waitUntil: "networkidle" });
      await wait(700);
    },
    /** Glide the pointer to an element and outline it. */
    async point(target, { hold = 900 } = {}) {
      const loc = typeof target === "string" ? page.locator(target).first() : target.first();
      await loc.scrollIntoViewIfNeeded();
      await wait(250);
      const b = await loc.boundingBox();
      if (!b) throw new Error("not visible: " + target);
      const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2;
      await page.evaluate(([px, py]) => window.__tutMove?.(px, py), [x, y]);
      // Keep the caption clear of the control being shown: move it to the top when the control is low down.
      await page.evaluate((low) => window.__tutCapTop?.(low), b.y + b.height > SIZE.height - 150);
      await page.evaluate((r) => window.__tutRing?.(r), { x: b.x, y: b.y, w: b.width, h: b.height });
      await wait(hold);
      return { loc, x, y };
    },
    async unring() {
      await page.evaluate(() => window.__tutRing?.(null));
    },
    async click(target, { hold = 700, after = 900, nav = false } = {}) {
      const { loc, x, y } = await t.point(target, { hold });
      await page.evaluate(([px, py]) => window.__tutClick?.(px, py), [x, y]);
      await t.unring();
      if (nav) await Promise.all([page.waitForLoadState("networkidle"), loc.click()]);
      else await loc.click();
      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(after);
    },
    async type(target, text, { delay = 55, clear = true } = {}) {
      const { loc } = await t.point(target, { hold: 500 });
      await t.unring();
      await loc.click();
      if (clear) await loc.fill("");
      await loc.pressSequentially(String(text), { delay });
      await wait(400);
    },
    async select(target, option) {
      const { loc } = await t.point(target, { hold: 600 });
      await t.unring();
      await loc.selectOption(option);
      await wait(700);
    },
    async scroll(target) {
      const loc = typeof target === "string" ? page.locator(target).first() : target.first();
      await loc.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
      await wait(1100);
    },
    async scrollBy(dy) {
      await page.evaluate((d) => window.scrollBy({ top: d, behavior: "smooth" }), dy);
      await wait(1100);
    },
    async top() {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
      await wait(900);
    },
    /** Wait until the URL matches (server actions redirect with client-side navigation). */
    async waitUrl(re, timeout = 20000) {
      await page.waitForURL(re, { timeout });
      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(800);
    },
  };
  return t;
}

/** Signs in once (not recorded) and returns the session cookies. */
export async function sessionFor(browser, base, email, password) {
  const ctx = await browser.newContext({ viewport: SIZE });
  const page = await ctx.newPage();
  await page.goto(base + "/login", { waitUntil: "networkidle" });
  await page.getByPlaceholder("Username or Email Address").fill(email);
  await page.getByPlaceholder("Password").fill(password);
  await Promise.all([page.waitForURL(/\/(tenant|manager)/), page.getByRole("button", { name: /^Login/ }).click()]);
  const cookies = await ctx.cookies();
  await ctx.close();
  return cookies;
}

export async function launch() {
  return chromium.launch({ channel: "msedge", headless: true });
}

/** Records one tutorial to <outDir>/<code>-<slug>.mp4. */
export async function record(browser, tut, { base, outDir, tmpDir, cookies = [] }) {
  const dir = join(tmpDir, tut.code);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir, size: SIZE }, colorScheme: "light", deviceScaleFactor: 1 });
  const host = new URL(base).hostname;
  await ctx.addCookies([...cookies, { name: "theme", value: tut.theme ?? "light", domain: host, path: "/" }]);
  await ctx.addInitScript(OVERLAY);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on("dialog", (d) => d.accept()); // confirm() prompts such as "Reset password?"
  const opened = Date.now();
  let trimFrom = 0;
  const t = makeTutor(page, base);
  const started = Date.now();
  let error = null;
  try {
    await t.goto(typeof tut.start === "function" ? await tut.start(db()) : tut.start);
    await page.evaluate(() => window.__tutCard?.("<div class=\"brand\">REALTY PROJECT SALES</div>"));
    trimFrom = (Date.now() - opened) / 1000;
    await t.card(tut.title, tut.summary, `VIDEO ${tut.code}`);
    await tut.run(t);
    await t.clearCaption();
    await t.card(tut.endTitle ?? "You're done", tut.endText ?? "", `VIDEO ${tut.code}`, 2600);
  } catch (e) {
    error = e;
    await page.screenshot({ path: join(tmpDir, `${tut.code}-error.png`) }).catch(() => {});
  }
  await ctx.close();
  const webm = readdirSync(dir).find((f) => f.endsWith(".webm"));
  if (error) throw Object.assign(error, { video: webm && join(dir, webm) });
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${tut.code}-${tut.slug}.mp4`);
  const tmpOut = out + ".tmp.mp4";
  // H.264 + faststart plays in browsers, PowerPoint, Teams and on phones.
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", trimFrom.toFixed(2), "-i", join(dir, webm), "-c:v", "libx264", "-preset", "medium", "-crf", "24", "-pix_fmt", "yuv420p", "-r", "25", "-movflags", "+faststart", tmpOut]);
  if (existsSync(out)) rmSync(out);
  renameSync(tmpOut, out);
  return { out, seconds: Math.round((Date.now() - started) / 1000) };
}
