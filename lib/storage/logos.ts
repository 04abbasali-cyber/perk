import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { getEnv } from "@/lib/env";

/**
 * Card images: the café's logo, the photo behind the stamps, and an image used as the stamp itself.
 * Everything is re-encoded with sharp before it's stored, so what lands in the bucket is always a
 * plain PNG/JPEG of a known size, never the file as uploaded.
 */
import type { ImageKind } from "./kinds";
export type { ImageKind };

const ACCEPTED = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"]);
const MAX_BYTES: Record<ImageKind, number> = { logo: 5 * 1024 * 1024, cover: 8 * 1024 * 1024, stamp: 5 * 1024 * 1024 };
const LABEL: Record<ImageKind, string> = { logo: "Logo", cover: "Photo", stamp: "Stamp image" };
export const LOGO_MAX_BYTES = MAX_BYTES.logo;

/** Card photo: cropped to the wallet strip's shape (Apple strip 375×123 pt at 3x, Google hero 1032×336). */
export const COVER_SIZE = { width: 1125, height: 369 } as const;

const DEV_DIR = "dev-uploads";

export function isStorageConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Without Supabase keys, development saves into public/ so the designer still works locally. */
function savesToDevFolder(): boolean {
  return !isStorageConfigured() && process.env.NODE_ENV !== "production";
}

export function canUploadImages(): boolean {
  return isStorageConfigured() || savesToDevFolder();
}

/** Normalise any accepted image to a 512×512 transparent PNG. */
export async function normalizeLogo(input: Buffer): Promise<Buffer> {
  return sharp(input, { density: 300 })
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

export async function normalizeCover(input: Buffer): Promise<Buffer> {
  return sharp(input).rotate().resize(COVER_SIZE.width, COVER_SIZE.height, { fit: "cover", position: "attention" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}

/** Stamp image: square, transparent, small (it's drawn at ~70 px at most). */
export async function normalizeStamp(input: Buffer): Promise<Buffer> {
  return sharp(input, { density: 300 })
    .rotate()
    .trim({ threshold: 2 })
    .resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()
    .catch(() => sharp(input, { density: 300 }).resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
}

/**
 * Check, re-encode and store one image under `folder` (the shop's slug, or drafts/<id> before
 * sign-up). Returns its public URL. Throws a message fit to show the owner.
 */
export async function uploadImage(kind: ImageKind, folder: string, file: File): Promise<string> {
  if (!canUploadImages()) throw new Error("Image uploads aren't switched on yet.");
  if (!ACCEPTED.has(file.type) || (kind === "cover" && file.type === "image/svg+xml")) {
    throw new Error(kind === "cover" ? "Upload a JPG, PNG, WebP or GIF photo." : "Upload a PNG, JPG, WebP, GIF or SVG.");
  }
  if (file.size > MAX_BYTES[kind]) throw new Error(`${LABEL[kind]} must be under ${MAX_BYTES[kind] / 1024 / 1024} MB.`);
  const input = Buffer.from(await file.arrayBuffer());
  let body: Buffer;
  try {
    body = kind === "cover" ? await normalizeCover(input) : kind === "stamp" ? await normalizeStamp(input) : await normalizeLogo(input);
  } catch {
    throw new Error("We couldn't read that image. Try a PNG or JPG.");
  }
  const ext = kind === "cover" ? "jpg" : "png";
  const contentType = kind === "cover" ? "image/jpeg" : "image/png";
  const name = `${folder}/${kind === "logo" ? "" : `${kind}-`}${Date.now()}.${ext}`;

  if (savesToDevFolder()) {
    const file = path.join(process.cwd(), "public", DEV_DIR, ...name.split("/"));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    return `${getEnv().NEXT_PUBLIC_APP_URL}/${DEV_DIR}/${name}`;
  }
  const env = getEnv();
  const supabase = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { error } = await supabase.storage.from(env.SUPABASE_LOGO_BUCKET).upload(name, body, { contentType, upsert: false });
  if (error) {
    console.error(`[upload] ${kind} failed`, error);
    throw new Error(`${LABEL[kind]} upload failed. Try again in a moment.`);
  }
  return supabase.storage.from(env.SUPABASE_LOGO_BUCKET).getPublicUrl(name).data.publicUrl;
}

/** Kept for callers that upload a logo straight from a form. */
export const uploadLogo = (folder: string, file: File) => uploadImage("logo", folder, file);

/** True for URLs this app stored: anything else posted as an image URL is refused. */
export function isStoredImageUrl(url: string): boolean {
  const env = getEnv();
  const prefixes: string[] = [];
  if (env.SUPABASE_URL) prefixes.push(`${env.SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/${env.SUPABASE_LOGO_BUCKET}/`);
  if (process.env.NODE_ENV !== "production") prefixes.push(`${env.NEXT_PUBLIC_APP_URL}/${DEV_DIR}/`);
  return prefixes.some((p) => url.startsWith(p)) && !url.includes("..");
}

type ImageFields = { logoUrl?: string | null; coverUrl?: string | null; stampImageUrl?: string | null };

/**
 * Drop image URLs that didn't come from our uploads (a URL already on the shop is always fine).
 * Returns the bad field, if any, so the action can show an error instead of saving it.
 */
export function checkImageUrls(next: ImageFields, current: ImageFields = {}): keyof ImageFields | null {
  for (const k of ["logoUrl", "coverUrl", "stampImageUrl"] as const) {
    const v = next[k];
    if (v && v !== current[k] && !isStoredImageUrl(v)) return k;
  }
  return null;
}
