import posthog from "posthog-js";

// Client pageviews only, cookieless: no cookies or browser storage, no person profiles, so no consent banner.
// No autocapture or session replay; server-side events (lib/analytics.ts) carry the product signals.
// Only with our own project key (NEXT_PUBLIC_POSTHOG_KEY); unset = no client analytics.
const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
if (process.env.NODE_ENV === "production" && POSTHOG_KEY) {
  posthog.init(POSTHOG_KEY, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    ui_host: "https://us.posthog.com",
    defaults: "2025-05-24",
    cookieless_mode: "always",
    person_profiles: "never",
    capture_pageview: "history_change",
    autocapture: false,
    disable_session_recording: true,
  });
}
