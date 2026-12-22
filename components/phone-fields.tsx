"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { flushSync } from "react-dom";
import { formatPhoneTyping } from "@/lib/validation/phone";

/** Mobile number with the +1 in place, tidied into (613) 555-0142 while it's typed or autofilled. */
export function PhoneInput({ id = "phone", invalid, describedBy }: { id?: string; invalid?: boolean; describedBy?: string }) {
  const [value, setValue] = useState("");
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    // Mid-number edits keep what was typed, or the cursor would jump to the end.
    const atEnd = el.selectionStart === null || el.selectionStart === el.value.length;
    setValue(atEnd ? formatPhoneTyping(el.value) : el.value);
  };
  return (
    <div className={`flex h-14 items-center overflow-hidden rounded-2xl border bg-paper focus-within:ring-2 focus-within:ring-ink/25 ${invalid ? "border-danger" : "border-line focus-within:border-ink"}`}>
      <span className="flex h-full items-center border-r border-line px-3.5 text-[17px] text-ink-muted" aria-hidden>+1</span>
      <input
        id={id} name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(613) 555-0142" required
        value={value} onChange={onChange} onBlur={() => setValue((v) => formatPhoneTyping(v))}
        aria-invalid={invalid || undefined} aria-describedby={describedBy}
        className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[17px] placeholder:text-ink-muted/70 focus:outline-none"
      />
    </div>
  );
}

/**
 * Six boxes, one real input underneath: the phone's "from Messages" suggestion fills all six at once, and
 * the sixth digit submits. `attempt` is the last answer from the server; a new one empties the boxes.
 */
export function CodeInput({ attempt, invalid, busy }: { attempt: unknown; invalid?: boolean; busy?: boolean }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(attempt);
  if (attempt !== seen) {
    setSeen(attempt);
    setCode("");
  }
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const next = el.value.replace(/\D/g, "").slice(0, 6);
    const complete = next.length === 6 && code.length < 6;
    flushSync(() => setCode(next));
    if (complete) el.form?.requestSubmit();
  };
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">6-digit code</label>
      <input
        id={id} name="code" value={code} onChange={onChange} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" required autoFocus readOnly={busy}
        aria-invalid={invalid || undefined}
        className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 focus:outline-none"
      />
      <div className={`grid grid-cols-6 gap-2 ${busy ? "opacity-60" : ""}`} aria-hidden>
        {Array.from({ length: 6 }, (_, i) => {
          const current = focused && i === Math.min(code.length, 5);
          return (
            <span key={i} className={`grid h-14 place-items-center rounded-2xl border bg-paper font-mono text-[24px] ${invalid && !code ? "border-danger" : current ? "border-ink" : "border-line"} ${current ? "ring-2 ring-ink/25" : ""}`}>{code[i] ?? ""}</span>
          );
        })}
      </div>
    </div>
  );
}

/** "Send a new code", after a short wait so nobody taps it while the first text is still on its way. */
export function ResendButton({ sent, sending, wait = 30 }: { /** Changes with every text sent. */ sent: unknown; sending: boolean; wait?: number }) {
  const [left, setLeft] = useState(wait);
  const [round, setRound] = useState({ sent, n: 0 });
  if (round.sent !== sent) {
    setRound({ sent, n: round.n + 1 });
    setLeft(wait);
  }
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [waiting, round.n]);
  if (waiting) return <span className="py-2 text-ink-muted" role="status">{round.n > 0 ? "New code sent. " : ""}Resend in {left}s</span>;
  return <button type="submit" disabled={sending} className="py-2 text-ink underline underline-offset-4 disabled:opacity-50">{sending ? "Sending…" : "Send a new code"}</button>;
}
