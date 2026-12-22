import { describe, it, expect, afterEach } from "vitest";
import { formatPhone, maskPhone, parseCode, parsePhone, formatPhoneTyping } from "@/lib/validation/phone";
import { checkCode, dryRunCodeFor, sendCode } from "@/lib/sms/verify";
import { resetEnvCache } from "@/lib/env";

describe("parsePhone", () => {
  it("accepts the ways people type Canadian and US numbers", () => {
    for (const v of ["6135550142", "(613) 555-0142", "613.555.0142", "+1 613 555 0142", "1-613-555-0142", " 613 555 0142 "]) {
      expect(parsePhone(v)).toBe("+16135550142");
    }
  });

  it("refuses other countries, short numbers, toll-free and junk", () => {
    for (const v of ["", "555-0142", "+44 20 7946 0958", "+61 412 345 678", "0135550142", "6131550142", "8005550142", "9005550142", "4115550142", "613555014", "61355501423", "613-CALL-NOW"]) {
      expect(parsePhone(v)).toBeNull();
    }
  });

  it("formats and masks", () => {
    expect(formatPhone("+16135550142")).toBe("(613) 555-0142");
    expect(maskPhone("+16135550142")).toBe("(•••) •••-0142");
  });

  it("reads a six-digit code, spaces and all", () => {
    expect(parseCode(" 123 456 ")).toBe("123456");
    expect(parseCode("12345")).toBeNull();
    expect(parseCode("12345a")).toBeNull();
  });
});

describe("texting dry run", () => {
  afterEach(() => { delete process.env.SMS_DRY_RUN; resetEnvCache(); });

  it("accepts the logged code and nothing else", async () => {
    process.env.SMS_DRY_RUN = "1";
    resetEnvCache();
    await sendCode("+16135550142");
    const code = dryRunCodeFor("+16135550142");
    expect(await checkCode("+16135550142", code)).toBe(true);
    expect(await checkCode("+16135550199", code)).toBe(false);
    expect(await checkCode("+16135550142", code === "000000" ? "111111" : "000000")).toBe(false);
  });
});

describe("formatPhoneTyping", () => {
  it("tidies a number as it grows", () => {
    expect(["6", "613", "6135", "613555", "6135550", "6135550142"].map(formatPhoneTyping)).toEqual(["(6", "(613", "(613) 5", "(613) 555", "(613) 555-0", "(613) 555-0142"]);
  });
  it("drops the country code autofill adds", () => {
    expect(formatPhoneTyping("+16135550142")).toBe("(613) 555-0142");
    expect(formatPhoneTyping("16135550142")).toBe("(613) 555-0142");
  });
  it("leaves other countries and extra digits alone, so they're refused rather than mangled", () => {
    expect(formatPhoneTyping("+447700900123")).toBe("+447700900123");
    expect(formatPhoneTyping("613555014299")).toBe("613555014299");
  });
  it("never ends in punctuation, so backspace always removes a digit", () => {
    for (let n = 1; n <= 10; n++) expect(formatPhoneTyping("6135550142".slice(0, n))).toMatch(/\d$/);
  });
  it("gives back something parsePhone accepts", () => {
    expect(parsePhone(formatPhoneTyping("+1 613 555 0142"))).toBe("+16135550142");
  });
});
