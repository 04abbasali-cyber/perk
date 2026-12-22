import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnerEmail } from "@/lib/auth/session";
import { LoginForm } from "./form";
import { AuthShell } from "@/components/auth-shell";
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
    <AuthShell title="Welcome back" lede={google ? "Sign in with Google, or get a one-time link by email. There\u2019s no password." : "We\u2019ll email you a one-time sign-in link. There\u2019s no password."}>
      <div className="space-y-5">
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
      <p className="mt-8 text-[15px] leading-[1.5] text-ink-soft">New here? <Link href="/start" className="font-medium text-accent underline underline-offset-4">Design your card first</Link>. It takes a minute, and you sign up at the end.</p>
    </AuthShell>
  );
}
