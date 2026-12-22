import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { getEnv } from "@/lib/env";
import { emailSender } from "@/lib/email/send";

export const metadata = { title: "Check your email" };

/** "Punchline <hello@x.com>" → "hello@x.com" */
function senderAddress(from: string): string {
  return from.match(/<([^>]+)>/)?.[1] ?? from;
}

export default function CheckEmailPage() {
  const env = getEnv();
  const sender = emailSender(env) === "smtp" && env.SMTP_USER ? env.SMTP_USER : senderAddress(env.AUTH_EMAIL_FROM);
  return (
    <AuthShell title="Check your inbox" lede="We sent you a sign-in link. It works once and lasts 24 hours. You can close this tab.">
      <p className="border-t border-line pt-5 text-[15px] leading-[1.55] text-ink-soft">
        Not there after a minute? Look in spam or Promotions for an email from <span className="font-medium text-ink [overflow-wrap:anywhere]">{sender}</span>, and mark it &ldquo;not spam&rdquo;.
      </p>
      <Link href="/login" className="mt-5 inline-block text-[15px] font-medium text-accent underline underline-offset-4">Send it again, or use another email</Link>
    </AuthShell>
  );
}
