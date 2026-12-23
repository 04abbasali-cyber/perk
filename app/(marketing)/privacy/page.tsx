import Link from "next/link";
import { COMPANY, CONTACT_EMAIL, LegalPage, PRODUCT_NAME, Section } from "../legal";

export const metadata = {
  title: "Privacy policy",
  description: `What ${PRODUCT_NAME} collects from cafés and their customers, why, and your rights under Canadian privacy law (PIPEDA).`,
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`${PRODUCT_NAME} runs digital stamp cards for independent cafés, delivered to Apple Wallet, Google Wallet or a web card. This policy explains what we collect, why, who can see it, and the rights you have under Canada's Personal Information Protection and Electronic Documents Act (PIPEDA).`}
    >
      <Section title="1. Who is responsible">
        <p>{PRODUCT_NAME} is operated by <strong>{COMPANY}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;).</p>
        <p><strong>If you hold a stamp card:</strong> the café that issued your card decides how its loyalty program works and is responsible for its customer list. We run the service on the café&rsquo;s behalf and handle your information only to provide it.</p>
        <p><strong>If you run a café or work at one:</strong> we are responsible for the account information you give us.</p>
        <p>Our privacy contact is reachable at <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      </Section>

      <Section title="2. What we collect from cardholders">
        <p>When you sign up for a café&rsquo;s card, we collect:</p>
        <ul>
          <li><strong>Your first name.</strong> It shows on your card and lets staff greet you and find your card at the counter.</li>
          <li><strong>Your mobile number, your email address, or both, whichever you give us.</strong> Once confirmed, either one unlocks rewards and gets your card back if you change or lose your phone.</li>
          <li>For your number, we text you a one-time code to confirm it&rsquo;s yours, and staff can find your card by it. We never send marketing texts, and the café can&rsquo;t text you through {PRODUCT_NAME}.</li>
          <li>For your email, we send a link to confirm it&rsquo;s yours. We only send offers by email if you tick the box for them.</li>
          <li><strong>Your birthday (month and day only), if you choose to give it.</strong> We never ask for the year.</li>
          <li><strong>Your consent choices:</strong> that you accepted the card terms and whether you ticked &ldquo;send me offers by email&rdquo; or turned on offers on your card, with the exact wording shown and the date and time.</li>
          <li><strong>Your card activity:</strong> a card code (for example <code>ABCD-2345</code>), each stamp, reward and redemption, when it happened, and whether it was added by staff, the owner or the system.</li>
          <li><strong>Technical information:</strong> your IP address when you sign up or scan, used briefly to block abuse, and, if you add the card to Apple Wallet, a device identifier Apple provides so we can update the pass.</li>
        </ul>
        <p>We do <strong>not</strong> collect your location, payment details or what you buy.</p>
      </Section>

      <Section title="3. What we collect from cafés">
        <ul>
          <li>The owner&rsquo;s email address, used to sign in with a one-time link (we don&rsquo;t store passwords).</li>
          <li>Café details: name, logo, colours, reward rules and the café&rsquo;s web address.</li>
          <li>A staff PIN used to open the scanner, and a record of stamps given and rewards redeemed.</li>
          <li>Billing: your payment card is entered on Stripe&rsquo;s page and held by Stripe. We never see or store the card number. We keep Stripe&rsquo;s customer and subscription IDs and whether your plan is paid up.</li>
        </ul>
      </Section>

      <Section title="4. How we use information">
        <ul>
          <li>To create, update and restore stamp cards and wallet passes.</li>
          <li>To let a café&rsquo;s staff stamp cards and redeem rewards, and to let its owner see its own customers and visits.</li>
          <li>To send the emails you ask for, such as your card link or a sign-in link.</li>
          <li>To text you the one-time code that confirms your number or opens your card on a new phone. These are the only texts we send.</li>
          <li>To prevent abuse, such as repeated sign-ups or duplicate stamps.</li>
          <li>To keep the service secure, reliable and working.</li>
        </ul>
        <p><strong>Wallet notifications</strong> tell you a stamp was added or a reward is ready. If you turn on offers on your card, they also tell you about an offer from the café that issued it. We never send other companies&rsquo; advertising through your wallet card.</p>
      </Section>

      <Section title="5. Offers (consent)">
        <p><strong>On your card.</strong> The offers switch on your card is off until you turn it on. While it&rsquo;s on, the café that issued your card can put its offers on the card and notify you, at most twice in any 30 days. Turn it off on the same page at any time and the offers stop. We keep a record of when you turned it on or off, and whether you used an offer.</p>
        <p><strong>By email.</strong> The &ldquo;send me offers by email&rdquo; box is separate from the card terms and is never ticked for you. If you tick it, the café that issued your card may email you offers and news, in line with Canada&rsquo;s Anti-Spam Legislation (CASL). Every such email must include a way to unsubscribe, and you can also withdraw consent at any time by contacting the café or us. Your card keeps working either way.</p>
      </Section>

      <Section title="6. Who can see your information">
        <ul>
          <li><strong>The café that issued your card</strong> can see your first name, email, the last four digits of your number, birthday (if given), visits, rewards and offers choice. It can download its customer list.</li>
          <li><strong>Other cafés cannot.</strong> Each café&rsquo;s customer list is kept separate and is never shared with or combined with another café&rsquo;s.</li>
          <li><strong>We do not sell personal information</strong> and do not use it for advertising.</li>
        </ul>
        <p>We use service providers to run {PRODUCT_NAME}, under contracts that require them to protect the information:</p>
        <ul>
          <li><strong>Database and file storage</strong> (Supabase), with data stored in Canada.</li>
          <li><strong>Web hosting</strong> (Vercel), which processes requests in the United States.</li>
          <li><strong>Email delivery</strong> (Resend), in the United States.</li>
          <li><strong>Text-message codes</strong> (Twilio), in the United States, which receives your number to send the code.</li>
          <li><strong>Payments from cafés</strong> (Stripe), which processes the café&rsquo;s billing details, including in the United States. Cardholders&rsquo; information is never sent to Stripe.</li>
          <li><strong>Apple and Google</strong>, when you add a card to Apple Wallet or Google Wallet. The pass content passes through their systems under their own privacy policies.</li>
        </ul>
        <p>Information handled outside Canada may be accessible to courts, law enforcement and national security authorities of that country under its laws.</p>
      </Section>

      <Section title="7. How long we keep it">
        <p>We keep cardholder information while the café&rsquo;s program is active and your card exists. If you ask us to delete your card, or a café stops using {PRODUCT_NAME}, we delete the information within 30 days, except where we must keep a minimal record, such as proof of an offers consent or a record needed to resolve a dispute or meet a legal obligation.</p>
      </Section>

      <Section title="8. How we protect it">
        <p>Information is sent over encrypted connections, access is limited to the café it belongs to, staff access requires a PIN, and our systems use access controls and logging. No system is perfectly secure, but we take reasonable steps for the sensitivity of what we hold.</p>
      </Section>

      <Section title="9. Your rights">
        <p>You can ask us, or the café that issued your card, to:</p>
        <ul>
          <li><strong>Access</strong> the personal information we hold about you;</li>
          <li><strong>Correct</strong> anything that&rsquo;s wrong;</li>
          <li><strong>Withdraw consent</strong> to offers, on your card or by email;</li>
          <li><strong>Delete</strong> your card and the information tied to it.</li>
        </ul>
        <p>Email <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we will respond within 30 days. If you&rsquo;re not satisfied with our answer, you can complain to the <a className="underline" href="https://www.priv.gc.ca" target="_blank" rel="noreferrer">Office of the Privacy Commissioner of Canada</a>.</p>
        <p>If a breach of security creates a real risk of significant harm, we will notify the Privacy Commissioner and the people affected, as PIPEDA requires.</p>
      </Section>

      <Section title="10. Website analytics">
        <p>We don&rsquo;t currently use analytics or advertising cookies. If we add analytics, we&rsquo;ll update this policy first.</p>
      </Section>

      <Section title="11. Children">
        <p>{PRODUCT_NAME} is not directed at children under 13, and we don&rsquo;t knowingly collect their information. If you believe a child has signed up, contact us and we&rsquo;ll delete it.</p>
      </Section>

      <Section title="12. Changes to this policy">
        <p>If we make a material change, we&rsquo;ll post the new version here with a new date and, for cafés, tell you by email before it takes effect.</p>
      </Section>

      <Section title="13. Contact">
        <p>Questions or requests: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
        <p>{PRODUCT_NAME} is operated by {COMPANY}. See also our <Link className="underline" href="/terms">Terms</Link>.</p>
      </Section>
    </LegalPage>
  );
}
