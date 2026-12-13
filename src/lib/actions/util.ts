import { redirect } from "next/navigation";

export function go(path: string, msg?: { ok?: string; error?: string }): never {
  const [base, qs] = path.split("?");
  const p = new URLSearchParams(qs);
  if (msg) {
    p.delete("ok");
    p.delete("error");
  }
  if (msg?.ok) p.set("ok", msg.ok);
  if (msg?.error) p.set("error", msg.error);
  redirect(p.size ? `${base}?${p}` : base);
}

/** An error whose message is safe to show to the user. (Checked via a flag: class names are minified in production.) */
export class UserError extends Error {
  readonly userFacing = true;
}
const isUserFacing = (e: unknown): e is Error => e instanceof Error && (e as { userFacing?: boolean }).userFacing === true;

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const optStr = (f: FormData, k: string) => {
  const v = str(f, k);
  return v === "" ? null : v;
};
export function num(f: FormData, k: string, { min = 0, required = true } = {}) {
  const raw = str(f, k).replace(/,/g, "");
  if (raw === "" && !required) return null as unknown as number;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) throw new UserError(`Please enter a valid number for ${k}`);
  return n;
}
export function date(f: FormData, k: string, required = true) {
  const v = str(f, k);
  if (!v) {
    if (required) throw new UserError(`Please enter a date for ${k}`);
    return null as unknown as Date;
  }
  const d = new Date(v);
  if (isNaN(d.getTime())) throw new UserError(`Invalid date for ${k}`);
  return d;
}
export function need(v: string, name: string) {
  if (!v) throw new UserError(`${name} is required`);
  return v;
}
export const file = (f: FormData, k: string) => f.get(k) as File | null;

/** Runs an action body; converts UserError/UploadError into a flash error redirect. */
export async function attempt(back: string, fn: () => Promise<string | void>, ok?: string): Promise<never> {
  let dest: string | void;
  try {
    dest = await fn();
  } catch (e) {
    if (isUserFacing(e)) go(back, { error: e.message });
    // unique constraint violations
    if (e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002") go(back, { error: "That record already exists (duplicate value)." });
    throw e;
  }
  go(dest || back, ok ? { ok } : undefined);
}
