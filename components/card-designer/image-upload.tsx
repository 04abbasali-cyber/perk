"use client";

import { useRef, useState, type ReactNode } from "react";
import { uploadDesignImage } from "@/app/actions/upload-image";
import { shrinkImage } from "@/lib/client-image";
import type { ImageKind } from "@/lib/storage/kinds";

const ACCEPT: Record<ImageKind, string> = {
  logo: "image/png,image/jpeg,image/webp,image/svg+xml",
  cover: "image/png,image/jpeg,image/webp",
  stamp: "image/png,image/jpeg,image/webp,image/svg+xml",
};

/**
 * Uploads an image the moment it's picked and hands back its URL. The file input has no name, so a
 * surrounding form never posts the raw file; the design carries the URL instead.
 */
export function useImageUpload(kind: ImageKind, onUploaded: (url: string, file: File) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const start = async (picked: File) => {
    setError(null);
    setBusy(true);
    try {
      // Phone photos run to several MB; the server re-crops anyway, so send something small.
      const file = await shrinkImage(picked, kind === "cover" ? { maxSide: 2000, type: "image/jpeg", quality: 0.85 } : { maxSide: 1024, type: "image/png" });
      const fd = new FormData();
      fd.set("kind", kind);
      fd.set("file", file);
      const r = await uploadDesignImage(fd);
      if ("error" in r) setError(r.error);
      else onUploaded(r.url, picked);
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const field = (
    <input
      ref={input}
      type="file"
      accept={ACCEPT[kind]}
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        const f = e.currentTarget.files?.[0];
        if (f) void start(f);
      }}
    />
  );
  return { busy, error, open: () => input.current?.click(), field };
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <span aria-hidden className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

/** Small pill button used next to images: "Upload", "Change", "Remove". */
export function PillButton({ onClick, children, disabled, tone = "default" }: { onClick: () => void; children: ReactNode; disabled?: boolean; tone?: "default" | "quiet" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors disabled:opacity-60 ${tone === "quiet" ? "border-transparent text-ink-muted hover:text-ink" : "border-line bg-paper text-ink hover:border-ink-muted"}`}
    >
      {children}
    </button>
  );
}
