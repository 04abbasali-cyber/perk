import type { ReactNode } from "react";

/**
 * One thing to confirm, and the free stamps it's worth. The dashed slot is the stamp waiting to land;
 * it fills with a tick once that part is done. Native <details>, so it works before the page's script loads.
 */
export function ClaimRow({ title, gift = 0, open = false, done = false, note, children }: { title: string; gift?: number; open?: boolean; done?: boolean; note?: string; children?: ReactNode }) {
  const slot = (
    <span
      aria-hidden
      className={`grid h-9 w-9 flex-none place-items-center rounded-full text-[14px] font-semibold ${done ? "bg-ok text-white" : gift > 0 ? "border-2 border-dashed border-honey text-[#8a5f0f]" : "border-2 border-dashed border-line"}`}
    >
      {done ? <svg viewBox="0 0 20 20" className="h-5 w-5"><path d="M4.8 10.4l3.4 3.4 7-7.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg> : gift > 0 ? `+${gift}` : null}
    </span>
  );
  const head = (
    <>
      {slot}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-tight">{title}</span>
        {(note || gift > 0) && <span className="mt-0.5 block text-[14px] text-ink-muted">{note ?? `${gift} free ${gift === 1 ? "stamp" : "stamps"}`}</span>}
      </span>
    </>
  );
  if (done) return <div className="flex items-center gap-3 border-t border-line px-5 py-4">{head}</div>;
  return (
    <details className="group border-t border-line" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/30 [&::-webkit-details-marker]:hidden">
        {head}
        <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 flex-none text-ink-muted transition-transform group-open:rotate-180"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <div className="px-5 pb-6 pt-1">{children}</div>
    </details>
  );
}
