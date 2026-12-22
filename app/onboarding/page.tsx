import { redirect } from "next/navigation";
import { requireOwnerEmail } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getShopForOwnerEmail } from "@/lib/db/queries/shops";
import { getEnv } from "@/lib/env";
import { StartFlow } from "@/app/start/flow";
import { cookies } from "next/headers";
import { claimDraft, getDraft } from "@/lib/db/queries/drafts";
import { PENDING_DRAFT_COOKIE } from "@/lib/auth/providers";
import { canCreateShop } from "@/lib/auth/signup";
import { CONTACT_EMAIL, PRODUCT_NAME } from "@/lib/site";
import { signOut } from "@/lib/auth/config";
import { AuthShell } from "@/components/auth-shell";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Set up your café" };

export default async function OnboardingPage() {
  const email = await requireOwnerEmail();
  if (await getShopForOwnerEmail(db, email)) redirect("/dashboard");
  if (!canCreateShop(email)) {
    return (
      <AuthShell
        title="We’ll set your café up for you"
        lede={<>{PRODUCT_NAME} is done-for-you: we build your card, print your counter stand and get your staff going. There&rsquo;s no café linked to <span className="font-medium text-ink [overflow-wrap:anywhere]">{email}</span> yet.</>}
      >
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${PRODUCT_NAME} pilot for my café`)}`} className={buttonClass("primary", "lg", "w-full")}>Book a free pilot</a>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }} className="mt-3 text-center">
          <button className="py-2 text-[15px] text-ink-soft underline underline-offset-4">Sign in with a different email</button>
        </form>
      </AuthShell>
    );
  }
  const appHost = new URL(getEnv().NEXT_PUBLIC_APP_URL).host;
  // A design saved on /start before signing in opens straight on the go-live step.
  // Signed up with Google: the design was saved before we knew the email, so move it over now.
  const pending = (await cookies()).get(PENDING_DRAFT_COOKIE)?.value;
  if (pending) await claimDraft(db, pending, email);
  const draft = await getDraft(db, email);
  const seed = draft
    ? { design: { name: draft.name, brandColor: draft.brandColor, stampStyle: draft.stampStyle, pattern: draft.pattern ?? "none", stampLook: draft.stampLook ?? "classic", stampColor: draft.stampColor ?? null, logoUrl: draft.logoUrl ?? null, coverUrl: draft.coverUrl ?? null, photoMood: draft.photoMood ?? "natural", stampImageUrl: draft.stampImageUrl ?? null, stampsRequired: draft.stampsRequired, rewardText: draft.rewardText, welcomeStamps: draft.welcomeStamps }, slug: draft.slug, stampMode: draft.stampMode }
    : null;
  return (
    <main className="flex flex-1 flex-col">
      <StartFlow appHost={appHost} signedIn seed={seed} startAt={draft ? 2 : 0} />
    </main>
  );
}
