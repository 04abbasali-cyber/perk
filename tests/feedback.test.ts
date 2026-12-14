import { describe, it, expect } from "vitest";
import { feedbackMailto, FEEDBACK_EMAIL } from "@/lib/feedback";
import { CONTACT_EMAIL, PRODUCT_NAME } from "@/lib/site";

describe("feedbackMailto", () => {
  it("targets our contact inbox with the shop slug in the subject", () => {
    expect(FEEDBACK_EMAIL).toBe(CONTACT_EMAIL);
    expect(feedbackMailto("cafe-test")).toBe(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${PRODUCT_NAME} feedback (cafe-test)`)}`);
  });
  it("works without a shop", () => {
    expect(feedbackMailto()).toBe(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${PRODUCT_NAME} feedback`)}`);
  });
  it("never points at the original author's inboxes", () => {
    expect(feedbackMailto()).not.toMatch(/flowsxr|junadesign/);
  });
});
