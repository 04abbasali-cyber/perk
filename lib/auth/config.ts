import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/lib/db/client";
import { accounts, sessions, users, verificationTokens } from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { sendMagicLinkEmail } from "@/lib/email/send";
import { track } from "@/lib/analytics";
import { googleSignInEnabled } from "./providers";

const env = getEnv();

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, { usersTable: users, accountsTable: accounts, sessionsTable: sessions, verificationTokensTable: verificationTokens }),
  secret: env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: "database" },
  pages: { signIn: "/login", verifyRequest: "/login/check-email", error: "/login" },
  providers: [
    Resend({
      apiKey: env.AUTH_RESEND_KEY ?? "missing",
      from: env.AUTH_EMAIL_FROM,
      // Punchline-branded email with a unique subject; logs the link instead when Resend isn't configured.
      async sendVerificationRequest({ identifier, url }) {
        await sendMagicLinkEmail(identifier, url);
      },
    }),
    // Google only hands over verified addresses, so a café that first signed in by email link
    // can use Google with the same address and land on the same account.
    ...(googleSignInEnabled(env)
      ? [Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET, allowDangerousEmailAccountLinking: true })]
      : []),
  ],
  events: {
    signIn({ user, isNewUser }) {
      if (user.email) track("owner_signed_in", { new_user: isNewUser ?? false }, { distinctId: user.email.toLowerCase() });
    },
  },
});
