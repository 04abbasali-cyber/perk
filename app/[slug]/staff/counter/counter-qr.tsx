"use client";

import { useEffect, useState } from "react";
import { Qr } from "@/components/qr";
import { counterScanUrl } from "../actions";

const REFRESH_MS = 25_000;

/** Fetches a fresh self-stamp link before the last one expires, so a photo of the screen is useless later. */
export function CounterQr({ slug }: { slug: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => counterScanUrl(slug).then((u) => { if (alive) { setUrl(u); setFailed(false); } }, () => alive && setFailed(true));
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [slug]);
  return (
    <div className="mt-10 flex flex-col items-center gap-5">
      {url ? <Qr value={url} size={320} label="Scan to stamp your card" /> : <div className="grid h-[344px] w-[344px] place-items-center rounded-2xl bg-white text-ink-muted">Loading…</div>}
      <p className="max-w-sm text-[17px] font-medium">Bought something? Scan with your phone camera to add a stamp.</p>
      <p className="text-sm text-ink-muted">{failed ? "Can't reach the server. Check the Wi-Fi; the code will refresh when it's back." : "The code changes every 30 seconds."}</p>
    </div>
  );
}
