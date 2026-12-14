import { describe, it, expect } from "vitest";
import { canCreateShop } from "@/lib/auth/signup";

describe("owner sign-up allowlist", () => {
  it("lets anyone in when unset or blank", () => {
    expect(canCreateShop("a@b.c", undefined)).toBe(true);
    expect(canCreateShop("a@b.c", " , ")).toBe(true);
  });
  it("matches exact emails and @domains, case-insensitively", () => {
    const list = "Owner@MapleBean.ca, @punchline.cafe";
    expect(canCreateShop("owner@maplebean.ca", list)).toBe(true);
    expect(canCreateShop("abbas@punchline.cafe", list)).toBe(true);
    expect(canCreateShop("someone@gmail.com", list)).toBe(false);
    expect(canCreateShop("x@notpunchline.cafe", list)).toBe(false);
  });
});
