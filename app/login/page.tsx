import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnerEmail } from "@/lib/auth/session";
import { LoginForm } from "./form";
import { BrandLogo } from "@/components/brand-logo";
import { GoogleButton, OrDivider } from "@/components/google-button";
import { googleSignInEnabled } from "@/lib/auth/providers";
import { signInWithGoogle } from "./actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage(props: PageProps<"/login">) {
  const email = await getOwnerEmail();
  if (email) redirect("/dashboard");
  const sp = await props.searchParams;
  const error = typeof sp.error === "string" ? sp.error : undefined;
  const google = googleSignInEnabled();
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 inline-flex items-center gap-2">
          <BrandLogo />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to your shop</h1>
        <p className="mt-1 text-ink-soft">{google ? "Use your Google account, or get a one-time link by email. No password needed." : "We\u2019ll email you a one-time sign-in link. No password needed."}</p>
        <div className="mt-8 space-y-6">
          {google && (
            <>
              <form action={signInWithGoogle}>
                <GoogleButton />
              </form>
              <OrDivider />
            </>
          )}
          <LoginForm authError={error} autoFocus={!google} />
        </div>
        <p className="mt-8 text-sm text-ink-muted">New here? <Link href="/start" className="font-medium text-accent underline underline-offset-4">Design your card first</Link>. It takes a minute and you sign up at the end.</p>
        <p className="mt-2 text-sm text-ink-muted">By signing in you agree to our <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
      </div>
    </main>
  );
}
