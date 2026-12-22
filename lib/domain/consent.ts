import type { ConsentKind } from "@/lib/db/schema";

/**
 * The exact checkbox wording shown on the sign-up form. The same strings are stored in the consent log
 * with every sign-up, so a record always shows what the customer actually saw. Change the wording here
 * and every future record carries the new text; past records keep theirs.
 */
export function consentWording(kind: ConsentKind, shopName: string): string {
  switch (kind) {
    case "terms":
      return `I agree to the ${shopName} stamp card terms and privacy policy.`;
    case "marketing":
      return `Send me offers and news from ${shopName} by email. I can unsubscribe at any time.`;
    case "wallet_offers":
      return `Send me offers from ${shopName} on this card, at most two a month. I can turn them off here at any time.`;
  }
}

/** Stored as the "terms" consent for a card added straight from the poster (no form). */
export function instantTermsWording(shopName: string): string {
  return `By adding the ${shopName} stamp card you agree to its terms and privacy policy.`;
}
