import { redirect } from "next/navigation";
import { getOwnerEmail } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getShopForOwnerEmail } from "@/lib/db/queries/shops";
import { getEnv } from "@/lib/env";
import { presetDesign } from "@/lib/card-design";
import { StartFlow } from "./flow";
import { googleSignInEnabled } from "@/lib/auth/providers";

export const metadata = {
  title: "Design your stamp card",
  description: "Design your café's digital stamp card in a minute. Free 30-day pilot, no payment details.",
};

/** Public entry to onboarding: design first, account last. Signed-in owners finish on /onboarding. */
export default async function StartPage({ searchParams }: PageProps<"/start">) {
  const email = await getOwnerEmail();
  if (email) redirect((await getShopForOwnerEmail(db, email)) ? "/dashboard" : "/onboarding");
  const sp = await searchParams;
  const style = typeof sp.style === "string" ? sp.style : null;
  const preset = presetDesign(style);
  const appHost = new URL(getEnv().NEXT_PUBLIC_APP_URL).host;
  return (
    <main className="flex flex-1 flex-col">
      <StartFlow appHost={appHost} signedIn={false} seed={preset ? { design: preset } : null} seedFromUrl={!!preset} google={googleSignInEnabled()} />
    </main>
  );
}
