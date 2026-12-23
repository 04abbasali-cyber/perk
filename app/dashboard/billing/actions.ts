"use server";

import { redirect } from "next/navigation";
import { requireShop } from "@/lib/auth/session";
import { billingEnabled, createCheckoutUrl, createPortalUrl, shopBillingState } from "@/lib/billing/stripe";
import { needsPayment } from "@/lib/billing/state";

/** "Add payment details": off to Stripe's checkout page. A café that already pays goes to its billing page instead. */
export async function startCheckout(): Promise<void> {
  const { shop, ownerEmail } = await requireShop();
  if (!billingEnabled()) redirect("/dashboard/billing");
  let url: string;
  try {
    url = needsPayment(shopBillingState(shop)) || !shop.stripeCustomerId ? await createCheckoutUrl(shop, ownerEmail) : await createPortalUrl(shop);
  } catch (e) {
    console.error("[billing] checkout failed:", (e as Error).message);
    redirect("/dashboard/billing?error=stripe");
  }
  redirect(url);
}

/** "Manage billing": Stripe's page to change card, see invoices or cancel. */
export async function openBillingPortal(): Promise<void> {
  const { shop } = await requireShop();
  if (!billingEnabled() || !shop.stripeCustomerId) redirect("/dashboard/billing");
  let url: string;
  try {
    url = await createPortalUrl(shop);
  } catch (e) {
    console.error("[billing] portal failed:", (e as Error).message);
    redirect("/dashboard/billing?error=portal");
  }
  redirect(url);
}
