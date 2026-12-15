import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const sendMail = vi.fn(async () => ({ messageId: "x" }));
const createTransport = vi.fn(() => ({ sendMail }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

const KEYS = ["AUTH_RESEND_KEY", "SMTP_USER", "SMTP_PASSWORD", "AUTH_EMAIL_FROM", "NODE_ENV"] as const;
let saved: Record<string, string | undefined>;

async function load(env: Partial<Record<(typeof KEYS)[number], string>>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  vi.resetModules();
  return import("@/lib/email/send");
}

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  sendMail.mockClear();
  createTransport.mockClear();
});
afterEach(() => {
  const env = process.env as Record<string, string | undefined>;
  for (const k of KEYS) if (saved[k] === undefined) delete env[k]; else env[k] = saved[k];
});

const shop = { name: "Maple & Bean", slug: "maple-bean", brandColor: "#1F4D3A", logoUrl: null, rewardText: "A free latte", stampsRequired: 8 } as never;

describe("email sending", () => {
  it("sends through Gmail SMTP as the account, keeping the brand name", async () => {
    const m = await load({ SMTP_USER: "punchline.demo@gmail.com", SMTP_PASSWORD: "app-pass", AUTH_EMAIL_FROM: "Punchline <login@punchline.cafe>" });
    expect(m.emailSender()).toBe("smtp");
    await m.sendCardLinkEmail("guest@example.org", shop, "https://x.test/maple-bean/card/1/open?t=a");
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: "smtp.gmail.com", port: 465, secure: true }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: "Punchline <punchline.demo@gmail.com>", to: "guest@example.org" }));
    const call = (sendMail.mock.calls[0] as unknown as [{ subject: string; html: string }])[0];
    expect(call.html).toContain("https://x.test/maple-bean/card/1/open?t=a");
  });

  it("refuses customer email on a live site with no sender, but still logs owner sign-in links", async () => {
    const m = await load({ NODE_ENV: "production" });
    expect(m.isEmailConfigured()).toBe(false);
    await expect(m.sendCardLinkEmail("guest@example.org", shop, "https://x.test/a")).rejects.toBeInstanceOf(m.EmailNotConfigured);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await m.sendMagicLinkEmail("owner@example.org", "https://x.test/api/auth/callback");
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("prefers Resend when both are set", async () => {
    const m = await load({ AUTH_RESEND_KEY: "re_x", SMTP_USER: "a@gmail.com", SMTP_PASSWORD: "p" });
    expect(m.emailSender()).toBe("resend");
  });

  it("builds the Gmail From line", async () => {
    const m = await load({});
    expect(m.smtpFrom("Punchline <login@punchline.cafe>", "a@gmail.com")).toBe("Punchline <a@gmail.com>");
    expect(m.smtpFrom("login@punchline.cafe", "a@gmail.com")).toBe("Punchline <a@gmail.com>");
  });
});
