import { CONTACT_EMAIL, PRODUCT_NAME } from "@/lib/site";

/** Where in-app feedback links and email replies go. */
export const FEEDBACK_EMAIL = CONTACT_EMAIL;

export function feedbackMailto(shopSlug?: string): string {
  const subject = shopSlug ? `${PRODUCT_NAME} feedback (${shopSlug})` : `${PRODUCT_NAME} feedback`;
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
