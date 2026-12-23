import Link from "next/link";
import { requireShop } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/config";
import { DashNav } from "./nav";
import { FeedbackLink } from "@/components/feedback-link";
import { PunchlineMark } from "@/components/punchline-mark";
import { PRODUCT_NAME } from "@/lib/site";
import { shopBillingState } from "@/lib/billing/stripe";
import { BillingBanner } from "./billing-banner";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const { shop, ownerEmail } = await requireShop();
  const initial = shop.name.trim().slice(0, 1).toUpperCase() || "?";
  return (
    <div className="flex min-h-full flex-1 flex-col bg-cream lg:flex-row lg:p-3">
      <aside className="no-print bg-accent text-cream lg:sticky lg:top-3 lg:flex lg:h-[calc(100dvh-1.5rem)] lg:w-64 lg:flex-none lg:flex-col lg:rounded-[1.25rem]">
        <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:px-6 lg:pt-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-cream">
            <PunchlineMark className="h-auto w-6" />
            <span className="font-heading text-lg font-semibold tracking-tight">{PRODUCT_NAME}</span>
          </Link>
          <div className="flex min-w-0 items-center gap-3 rounded-xl bg-white/8 px-2.5 py-2 lg:mt-6">
            <span aria-hidden className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-cream font-heading text-sm font-semibold text-accent">{initial}</span>
            <span className="min-w-0">
              <span className="hidden text-[11px] uppercase tracking-[0.12em] text-cream/50 lg:block">Your shop</span>
              <span className="block truncate text-sm font-medium">{shop.name}</span>
            </span>
          </div>
        </div>
        <div className="lg:mt-2">
          <DashNav />
        </div>
        <div className="mt-auto hidden border-t border-white/10 px-6 py-5 lg:block">
          <p className="truncate text-xs text-cream/60">{ownerEmail}</p>
          <form className="mt-2" action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
            <button className="text-xs text-cream/75 underline underline-offset-2 hover:text-cream">Sign out</button>
          </form>
          <p className="mt-2"><FeedbackLink shopSlug={shop.slug} className="text-xs text-cream/75 underline underline-offset-2 hover:text-cream" /></p>
          <p className="mt-3 text-[11px] text-cream/45"><Link href="/privacy" className="hover:text-cream">Privacy</Link> · <Link href="/terms" className="hover:text-cream">Terms</Link></p>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-6 lg:px-10 lg:py-7">
        <BillingBanner state={shopBillingState(shop)} />
        {children}
        <div className="no-print mt-12 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-4 text-xs text-ink-muted lg:hidden">
          <span className="truncate">{ownerEmail}</span>
          <Link href="/dashboard/billing" className="text-ink-soft underline">Billing</Link>
          <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
            <button className="text-ink-soft underline">Sign out</button>
          </form>
          <FeedbackLink shopSlug={shop.slug} />
        </div>
      </main>
    </div>
  );
}
