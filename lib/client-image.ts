"use client";

/**
 * Shrink an image in the browser before it's uploaded. Phone photos are often 3–8 MB, and Vercel
 * refuses request bodies over about 4.5 MB before the app sees them, so a save with a big photo would
 * fail with no message. The server still resizes and re-encodes everything; this only keeps the
 * upload small. SVGs and images already small enough pass through untouched.
 */
export async function shrinkImage(file: File, { maxSide, type, quality = 0.86, skipUnder = 900_000 }: { maxSide: number; type: "image/png" | "image/jpeg"; quality?: number; skipUnder?: number }): Promise<File> {
  if (file.type === "image/svg+xml") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= skipUnder) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    if (!blob || blob.size >= file.size) return file;
    const ext = type === "image/png" ? "png" : "jpg";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + ext, { type });
  } catch {
    return file; // Unreadable here (e.g. HEIC on some browsers): let the server decide.
  }
}

/** Put a (shrunk) file back into a file input so it posts with the form. */
export function setInputFile(input: HTMLInputElement, file: File): void {
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
}

/**
 * The colour a logo is "about": the most common saturated colour, darkened until white text holds
 * 4.5:1 on it (every card colour has to carry white text). Null for logos that are all white/black.
 */
export async function logoColour(file: File, readable: (hex: string) => boolean, darken: (hex: string) => string): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = 48;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, size, size);
    const px = ctx.getImageData(0, 0, size, size).data;
    const buckets = new Map<number, { w: number; r: number; g: number; b: number }>();
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
      if (a < 200) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (min > 232 || max < 28) continue; // paper white / pure black: not a brand colour
      const sat = max === 0 ? 0 : (max - min) / max;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const w = 1 + sat * 4;
      const cur = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
      buckets.set(key, { w: cur.w + w, r: cur.r + r * w, g: cur.g + g * w, b: cur.b + b * w });
    }
    let best: { w: number; r: number; g: number; b: number } | null = null;
    for (const v of buckets.values()) if (!best || v.w > best.w) best = v;
    if (!best || best.w < 12) return null;
    const hex = "#" + [best.r, best.g, best.b].map((c) => Math.round(c / best!.w).toString(16).padStart(2, "0")).join("");
    let out = hex;
    for (let i = 0; i < 12 && !readable(out); i++) out = darken(out);
    return out;
  } catch {
    return null;
  }
}
