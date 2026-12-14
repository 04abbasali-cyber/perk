/**
 * Single source of truth for who runs this service, used by the footer, legal pages, emails and
 * feedback links. Set these in the environment (Vercel → Settings → Environment Variables) so the
 * legal pages name the right business without a code change.
 */

/** Product name shown in legal copy. Changes with the rebrand. */
export const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME || "Punchline";
/** Legal name of the business that operates the service (sole proprietorship or company). */
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "[Business name]";
/** Where customers, cafés and privacy requests reach a person. Also the email reply-to. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "privacy@example.com";
/** Province whose laws govern the terms, e.g. "Ontario". */
export const PROVINCE = process.env.NEXT_PUBLIC_LEGAL_PROVINCE || "[Province]";

/** Open-source project this app is built on; credited in the footer. */
export const SOURCE_URL = "https://github.com/prasanthsasikumar/perk";
/** Public hostname of this deployment (from NEXT_PUBLIC_APP_URL), for copy like "host/your-shop". */
export const APP_HOST = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").host;
