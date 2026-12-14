import { describe, it, expect } from "vitest";
import { maskEmail, parseJoinForm } from "@/lib/validation/join";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const valid = { firstName: "Ali", email: "Ali@Example.com", terms: "on", platform: "apple" };

describe("parseJoinForm", () => {
  it("accepts the minimum: name, email, terms", () => {
    const r = parseJoinForm(form(valid));
    expect(r).toEqual({ ok: true, data: { firstName: "Ali", email: "ali@example.com", birthMonth: null, birthDay: null, marketingOptIn: false, platform: "apple" } });
  });

  it("reads the offers box and a birthday", () => {
    const r = parseJoinForm(form({ ...valid, marketing: "on", birthMonth: "2", birthDay: "29" }));
    expect(r.ok && r.data).toMatchObject({ marketingOptIn: true, birthMonth: 2, birthDay: 29 });
  });

  it("requires the terms box", () => {
    const r = parseJoinForm(form({ ...valid, terms: "" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.terms).toBeTruthy();
  });

  it("rejects a missing name and a bad email together", () => {
    const r = parseJoinForm(form({ ...valid, firstName: "   ", email: "nope" }));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["email", "firstName"]);
  });

  it("rejects half a birthday and impossible dates", () => {
    expect(parseJoinForm(form({ ...valid, birthMonth: "4" })).ok).toBe(false);
    expect(parseJoinForm(form({ ...valid, birthMonth: "4", birthDay: "31" })).ok).toBe(false);
    expect(parseJoinForm(form({ ...valid, birthMonth: "13", birthDay: "1" })).ok).toBe(false);
  });

  it("falls back to the web card for an unknown platform", () => {
    const r = parseJoinForm(form({ ...valid, platform: "fax" }));
    expect(r.ok && r.data.platform).toBe("web");
  });
});

describe("maskEmail", () => {
  it("keeps only the first letter and the domain", () => {
    expect(maskEmail("priya@example.com")).toBe("p•••@example.com");
  });
});
