import { PrismaClient } from "@prisma/client";

// schema.prisma's directUrl (used by migrations) falls back to the pooled URL when the
// host doesn't provide a separate unpooled one.
process.env.DATABASE_URL_UNPOOLED ??= process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Neon's free tier suspends idle databases; allow time for a cold start (Prisma's default is 5s). */
function withConnectTimeout(url: string | undefined) {
  if (!url || !url.startsWith("postgres") || /[?&]connect_timeout=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}connect_timeout=15`;
}

export const db = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: withConnectTimeout(process.env.DATABASE_URL) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** Atomically increments a named counter and returns the new value. */
export async function nextNumber(name: string): Promise<number> {
  const c = await db.counter.upsert({
    where: { name },
    create: { name, value: 1 },
    update: { value: { increment: 1 } },
  });
  return c.value;
}

export async function nextRef(name: string, prefix: string, pad = 4, withYear = false) {
  const n = await nextNumber(withYear ? `${name}-${new Date().getFullYear()}` : name);
  const num = String(n).padStart(pad, "0");
  return withYear ? `${prefix}-${new Date().getFullYear()}-${num}` : `${prefix}-${num}`;
}
