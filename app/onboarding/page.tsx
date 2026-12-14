import { redirect } from "next/navigation";
import { requireOwnerEmail } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getShopForOwnerEmail } from "@/lib/db/queries/shops";
import { getEnv } from "@/lib/env";
import { OnboardingForm } from "./form";
import { canCreateShop } from "@/lib/auth/signup";
import { CONTACT_EMAIL, PRODUCT_NAME } from "@/lib/site";
import { signOut } from "@/lib/auth/config";

export const metadata = { title: "Set up your shop" };

export default async function OnboardingPage() {
  const email = await requireOwnerEmail();
  if (await getShopForOwnerEmail(db, email)) redirect("/dashboard");
  if (!canCreateShop(email)) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16">
        <h1 className="text-3xl">We&rsquo;ll set your café up for you</h1>
        <p className="mt-3 text-ink-soft">{PRODUCT_NAME} is done-for-you: we build your card, print your counter stand and get your staff going. There&rsquo;s no café linked to <span className="font-medium text-ink">{email}</span> yet.</p>
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${PRODUCT_NAME} pilot for my café`)}`} className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-accent px-6 font-medium text-accent-ink">Book a free pilot</a>
        <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }} className="mt-4 text-center">
          <button className="text-sm text-ink-soft underline">Sign in with a different email</button>
        </form>
      </main>
    );
  }
  const appHost = new URL(getEnv().NEXT_PUBLIC_APP_URL).host;
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:py-14">
      <div className="mb-8">
        <p className="text-sm font-medium text-accent-strong">Welcome to {PRODUCT_NAME}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Set up your stamp card</h1>
        <p className="mt-2 max-w-prose text-ink-soft">Takes about two minutes. You can change everything except your URL later.</p>
      </div>
      <OnboardingForm appHost={appHost} />
    </main>
  );
}
