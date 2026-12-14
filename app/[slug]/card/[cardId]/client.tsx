"use client";

import { useActionState, useEffect, useRef } from "react";
import { backupCardEmail, openCardHere, sendOpenLink, type BackupState, type OpenLinkState } from "../../actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Locked card page: email the owner a single-use link that opens the card on this phone. */
export function SendOpenLink({ slug, cardId, maskedEmail }: { slug: string; cardId: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState<OpenLinkState, FormData>(() => sendOpenLink(slug, cardId), {});
  if (state.sentTo) return <p className="text-[15px] text-ok" role="status">Sent to {state.sentTo}. Open the email on this phone and tap the button.</p>;
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" loading={pending} className="w-full">Email a link to {maskedEmail}</Button>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

/** The emailed link lands here; the tap (not the page load) spends it, so mail scanners can't. */
export function OpenHereButton({ slug, cardId, token }: { slug: string; cardId: string; token: string }) {
  const [, action, pending] = useActionState<null, FormData>(async () => { await openCardHere(slug, cardId, token); return null; }, null);
  return (
    <form action={action}>
      <Button type="submit" loading={pending} className="w-full">Open my card on this phone</Button>
    </form>
  );
}

/**
 * Opens the wallet pass once, right after sign-up (?add=apple|google). The URL is cleaned first so a
 * reload or the back button doesn't offer the pass again.
 */
export function AutoAddToWallet({ href }: { href: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("add");
    window.history.replaceState(null, "", url.pathname + url.search);
    // Not cleared on unmount: React's dev double-run would otherwise cancel it and the ref stops a retry.
    setTimeout(() => window.location.assign(href), 350);
  }, [href]);
  return null;
}

export function BackupForm({ slug, cardId, defaultEmail }: { slug: string; cardId: string; defaultEmail: string }) {
  const [state, action, pending] = useActionState<BackupState, FormData>(backupCardEmail.bind(null, slug, cardId), {});
  if (state.ok) return <p className="text-sm text-ok">Sent! Check your inbox.</p>;
  return (
    <form action={action} className="flex gap-2">
      <Input name="email" type="email" placeholder="you@example.com" defaultValue={defaultEmail} required aria-label="Email" invalid={!!state.error} />
      <Button type="submit" variant="secondary" loading={pending} className="shrink-0">Email me</Button>
      {state.error && <p className="basis-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
