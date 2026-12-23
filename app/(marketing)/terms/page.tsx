import Link from "next/link";
import { COMPANY, CONTACT_EMAIL, LegalPage, PRODUCT_NAME, PROVINCE, Section } from "../legal";

export const metadata = { title: "Terms", description: `The terms for cafés and cardholders using ${PRODUCT_NAME} stamp cards.` };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro={`These terms cover using ${PRODUCT_NAME}: by cardholders who collect stamps at a café, and by cafés that run a stamp card with us. Part A applies to everyone, Part B to cardholders and Part C to cafés.`}
    >
      <h2 className="text-sm font-medium uppercase tracking-wide text-ink-muted">Part A · Everyone</h2>

      <Section title="1. About the service">
        <p>{PRODUCT_NAME} is operated by <strong>{COMPANY}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;). It lets independent cafés offer a digital stamp card that customers keep in Apple Wallet, Google Wallet or a web browser, and lets café staff add stamps and redeem rewards. By signing up for a card or using {PRODUCT_NAME} as a café, you agree to these terms and our <Link className="underline" href="/privacy">Privacy Policy</Link>.</p>
      </Section>

      <Section title="2. Third-party services">
        <p>Wallet passes depend on Apple Wallet and Google Wallet, which have their own terms. We use hosting, database, email and payment providers to run the service. We aren&rsquo;t responsible for outages or changes in those services, though we&rsquo;ll work to limit their effect on you.</p>
      </Section>

      <Section title="3. Availability and changes">
        <p>We work to keep {PRODUCT_NAME} running, but we can&rsquo;t promise it will always be available or error-free. We may improve or change features. If we change these terms in a way that matters, we&rsquo;ll post the new version here with a new date, and tell cafés by email before it takes effect.</p>
      </Section>

      <Section title="4. Limitation of liability">
        <p>{PRODUCT_NAME} is provided &ldquo;as is&rdquo;. To the extent the law allows, we are not liable for indirect or consequential losses, or for lost stamps or rewards caused by events outside our reasonable control. Nothing in these terms limits rights you have under consumer protection laws that cannot be waived.</p>
      </Section>

      <Section title="5. Governing law">
        <p>These terms are governed by the laws of the Province of {PROVINCE} and the federal laws of Canada that apply there.</p>
      </Section>

      <h2 className="pt-4 text-sm font-medium uppercase tracking-wide text-ink-muted">Part B · Cardholders</h2>

      <Section title="6. Your card">
        <ul>
          <li>Each café&rsquo;s card is <strong>free</strong>, personal to you and can&rsquo;t be sold or transferred. One card per person per café.</li>
          <li>New cards may start with bonus stamps, as shown when you sign up.</li>
          <li>Stamps and rewards have <strong>no cash value</strong> and can only be used at the café that issued the card.</li>
          <li>Give a real first name and an email you can access: it&rsquo;s how you get your card back if you lose your phone.</li>
        </ul>
      </Section>

      <Section title="7. Rewards are set by the café">
        <p>The café decides how many stamps earn a reward, what the reward is, and when stamps are given (for example, one per visit). The café may change or end its program; if it does, it should honour rewards you&rsquo;ve already earned within a reasonable time. Offers a café puts on your card are the café&rsquo;s own, run until the day shown, and a free extra can be used once per card. Questions about whether a stamp, reward or offer is due are between you and the café, though we&rsquo;re happy to help with a correction.</p>
      </Section>

      <Section title="8. Fair use">
        <p>Don&rsquo;t create multiple cards to collect extra bonus stamps, copy or share another person&rsquo;s card, or interfere with the service. The café or we may correct stamps or close a card that was used this way.</p>
      </Section>

      <Section title="9. Leaving">
        <p>You can delete the card from your wallet at any time. To have your information deleted, email <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or ask the café.</p>
      </Section>

      <h2 className="pt-4 text-sm font-medium uppercase tracking-wide text-ink-muted">Part C · Cafés</h2>

      <Section title="10. Your account">
        <p>You must be authorized to act for the café. You&rsquo;re responsible for keeping your sign-in email and staff PIN secure and for activity under them; change the PIN if it may have been shared beyond your staff.</p>
      </Section>

      <Section title="11. Pilot and fees">
        <ul>
          <li><strong>Free pilot.</strong> Every café starts with a free 30-day pilot from the day its card goes live. We don&rsquo;t ask for payment details to start.</li>
          <li><strong>Fee.</strong> To keep using {PRODUCT_NAME} after the pilot, add a payment card in your dashboard. The fee is CA$50 a month, plus any sales tax we&rsquo;re required to charge, billed monthly in advance through our payment provider, Stripe. Nothing is charged until the pilot ends. A different price only applies if we agree it with you in writing.</li>
          <li><strong>Cancelling.</strong> You can cancel any time from the Billing page in your dashboard. Your plan stops at the end of the month you&rsquo;ve paid for, and we don&rsquo;t refund part months.</li>
          <li><strong>Unpaid fees.</strong> If the pilot ends without a payment card, or a payment fails and isn&rsquo;t fixed, your card keeps working for 7 more days. After that we pause adding stamps and new sign-ups until payment is sorted. Existing cards, rewards and your customer list are kept and stay yours.</li>
          <li><strong>Price changes.</strong> We&rsquo;ll tell you by email at least 30 days before any change to the monthly fee, so you can cancel first if you don&rsquo;t want to continue.</li>
        </ul>
      </Section>

      <Section title="12. Your customer list">
        <ul>
          <li><strong>Your customer list belongs to you.</strong> We use it only to run your stamp card and never share it with, or combine it with, another café&rsquo;s.</li>
          <li>You can download it at any time. If you stop using {PRODUCT_NAME}, we&rsquo;ll give you a final copy on request and delete it within 30 days.</li>
          <li>You&rsquo;re responsible for how you use it outside {PRODUCT_NAME}. In particular, only email offers to customers who ticked the offers box, include an unsubscribe option and honour unsubscribes, as Canada&rsquo;s Anti-Spam Legislation (CASL) requires.</li>
          <li>Offers on stamp cards go only to customers who turned them on, and you can send at most two in any 30 days. They must be about your own café: no advertising for anyone else, and nothing misleading. You&rsquo;re responsible for honouring an offer until the last day it shows, even if you end it early for customers who haven&rsquo;t seen the change. We may remove an offer that breaks these rules.</li>
        </ul>
      </Section>

      <Section title="13. Your rewards and branding">
        <p>You set the reward rules and are responsible for honouring rewards your customers earn. You confirm you have the right to use the name and logo you give us, and you let us display them only to run your card, poster and pages.</p>
      </Section>

      <Section title="14. Ending">
        <p>Either of us can end a café&rsquo;s use of {PRODUCT_NAME} with notice by email. We may suspend access sooner for misuse or a breach of these terms. Sections about your customer list, liability and governing law continue after the end.</p>
      </Section>

      <Section title="15. Contact">
        <p>Questions about these terms: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      </Section>
    </LegalPage>
  );
}
