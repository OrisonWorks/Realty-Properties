import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Uploaded files (lease documents, certificates, attachments, property images).
 * - With BLOB_READ_WRITE_TOKEN set (Vercel): stored as *private* Vercel Blobs.
 * - Otherwise: stored on local disk under storage/uploads/.
 * Either way the database keeps a relative path "<folder>/<name>" and files are
 * only ever served through the access-checked /api/files route.
 */
export const STORAGE_ROOT = path.join(process.cwd(), "storage", "uploads");
const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const BLOB_PREFIX = "uploads/";

const ALLOWED: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const MAX_BYTES = 10 * 1024 * 1024;

export class UploadError extends Error {
  readonly userFacing = true;
}

const contentType = (name: string) => ALLOWED[path.extname(name).toLowerCase()] ?? "application/octet-stream";

/** Validates rel paths: exactly "<folder>/<file>" with safe characters only. */
function checkRel(rel: string) {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+\.[a-z0-9]+$/i.test(rel)) throw new Error("Invalid path");
}

/** Saves an uploaded File and returns its relative path, or null if no file. */
export async function saveUpload(file: File | null | undefined, folder: string, allowed = Object.keys(ALLOWED)) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = path.extname(file.name).toLowerCase();
  if (!allowed.includes(ext)) throw new UploadError(`File type ${ext || "(none)"} not allowed. Use ${allowed.join(", ")}`);
  if (file.size > MAX_BYTES) throw new UploadError("File is larger than 10 MB");
  const safeFolder = folder.replace(/[^a-z0-9-]/gi, "");
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const rel = `${safeFolder}/${name}`;
  const data = Buffer.from(await file.arrayBuffer());

  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    await put(BLOB_PREFIX + rel, data, { access: "private", contentType: contentType(name), addRandomSuffix: false });
  } else {
    const dir = path.join(STORAGE_ROOT, safeFolder);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), data);
  }
  return rel;
}

/** Reads a stored file by relative path (no traversal possible). */
export async function readUpload(rel: string): Promise<{ data: Uint8Array; type: string; name: string }> {
  checkRel(rel);
  const name = path.basename(rel);
  if (blobEnabled()) {
    const { get } = await import("@vercel/blob");
    const res = await get(BLOB_PREFIX + rel, { access: "private" });
    if (!res || res.statusCode !== 200) throw new Error("Not found");
    return { data: new Uint8Array(await new Response(res.stream).arrayBuffer()), type: contentType(name), name };
  }
  const full = path.resolve(STORAGE_ROOT, rel);
  if (!full.startsWith(path.resolve(STORAGE_ROOT) + path.sep)) throw new Error("Invalid path");
  return { data: new Uint8Array(await readFile(full)), type: contentType(name), name };
}

export const fileUrl = (rel: string | null | undefined) => (rel ? `/api/files/${rel}` : null);
