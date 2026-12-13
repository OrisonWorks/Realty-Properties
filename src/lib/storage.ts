import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const STORAGE_ROOT = path.join(process.cwd(), "storage", "uploads");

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

/** Saves an uploaded File under storage/uploads/<folder>/ and returns its relative path, or null if no file. */
export async function saveUpload(file: File | null | undefined, folder: string, allowed = Object.keys(ALLOWED)) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = path.extname(file.name).toLowerCase();
  if (!allowed.includes(ext)) throw new UploadError(`File type ${ext || "(none)"} not allowed. Use ${allowed.join(", ")}`);
  if (file.size > MAX_BYTES) throw new UploadError("File is larger than 10 MB");
  const safeFolder = folder.replace(/[^a-z0-9-]/gi, "");
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const dir = path.join(STORAGE_ROOT, safeFolder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `${safeFolder}/${name}`;
}

/** Resolves a stored relative path safely (no traversal). */
export async function readUpload(rel: string) {
  const full = path.resolve(STORAGE_ROOT, rel);
  if (!full.startsWith(path.resolve(STORAGE_ROOT) + path.sep)) throw new Error("Invalid path");
  const data = await readFile(full);
  return { data, type: ALLOWED[path.extname(full).toLowerCase()] ?? "application/octet-stream", name: path.basename(full) };
}

export const fileUrl = (rel: string | null | undefined) => (rel ? `/api/files/${rel}` : null);
