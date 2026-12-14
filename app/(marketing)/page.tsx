import Link from "next/link";
import { Fraunces, Instrument_Sans } from "next/font/google";
import { PunchlineMark } from "@/components/punchline-mark";
import { CONTACT_EMAIL } from "@/lib/site";
import { WalletCard, FakeQr, CupGlyph } from "./wallet-card";
import { LandingMotion } from "./landing-motion";
import { CardStyles } from "./card-styles";
import "./marketing.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz", "SOFT"], style: ["normal", "italic"] });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" });

export const metadata = {
  title: { absolute: "Punchline: digital stamp cards for independent cafés" },
  description: "Stamp cards that live in Apple Wallet and Google Wallet. We set it up, print your counter stand and train your staff. Free 60-day pilot, then CA$39/month.",
};

const PILOT_HREF = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Punchline pilot for my café")}`;

export default function MarketingPage() {
  return (
    <div className={`pl ${fraunces.variable} ${instrument.variable}`} data-landing>
      <a href="#main" className="pl-skip">Skip to content</a>

      <header className="pl-nav-wrap">
        <div className="pl-nav">
          <Link href="/" className="pl-brand" aria-label="Punchline home">
            <PunchlineMark className="pl-brand-mark" />
            <span>Punchline</span>
          </Link>
          <nav className="pl-nav-links" aria-label="Main">
            <a href="#how">How it works</a>
            <a href="#dashboard">Dashboard</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="pl-nav-end">
            <Link href="/login" className="pl-nav-signin">Sign in</Link>
            <a href={PILOT_HREF} className="pl-btn pl-btn--sm">Book a pilot</a>
          </div>
        </div>
      </header>

      <main id="main">
        {/* ── Hero: one object, centred. The card stamps itself on arrival. ── */}
        <section className="pl-hero" data-hero>
          <h1 className="pl-h1" data-hero-title>
            <span className="pl-line"><span>Every tenth coffee</span></span>
            <span className="pl-line">
              <span>
                is the{" "}
                <em className="pl-punch">
                  punchline
                  <svg className="pl-punch-slash" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden>
                    <path d="M4 30 C 90 22, 200 14, 296 8" pathLength={1} data-hero-slash />
                  </svg>
                </em>
                .
              </span>
            </span>
          </h1>
          <p className="pl-lede" data-hero-fade>
            Digital stamp cards for independent cafés. One scan at the counter and the card lives in Apple or Google Wallet. We set everything up for you.
          </p>
          <div className="pl-ctas" data-hero-fade>
            <a href={PILOT_HREF} className="pl-btn">Start a free 60-day pilot</a>
            <a href="#how" className="pl-btn pl-btn--ghost">See how it works</a>
          </div>

          <div className="pl-hero-stage" data-hero-stage>
            <div className="pl-hero-card" data-hero-card>
              <WalletCard stamps={2} id="hero" />
            </div>
            <p className="pl-chip pl-chip--a" data-hero-chip>
              <span className="pl-chip-dot" aria-hidden /> +2 stamps on us
            </p>
            <p className="pl-chip pl-chip--b" data-hero-chip>
              <WalletGlyph /> Added to Wallet
            </p>
          </div>
        </section>

        {/* ── Gone: each line gets the tally slash as it scrolls past. ── */}
        <section className="pl-gone" aria-labelledby="gone-title">
          <h2 id="gone-title" className="pl-gone-title">Loyalty, minus the baggage.</h2>
          <ul className="pl-strike">
            {[
              "Paper cards that go through the wash",
              "An app nobody downloads",
              "A tablet hogging the counter",
              "Points maths at the till",
              "A twelve-month contract",
            ].map((t) => (
              <li key={t} data-strike>
                <span className="pl-strike-text">{t}</span>
                <span className="pl-strike-slash" aria-hidden />
              </li>
            ))}
          </ul>
          <p className="pl-gone-after">Just a card in their phone that fills up every visit.</p>
        </section>

        {/* ── How it works: pinned, scroll-scrubbed. One card from scan to free drink. ── */}
        <section className="pl-story" id="how" data-story aria-labelledby="how-title">
          <div className="pl-story-inner">
            <div className="pl-story-copy">
              <div className="pl-story-head">
                <h2 id="how-title" className="pl-kicker">How it works</h2>
                <span className="pl-story-tally" aria-hidden data-tally>
                  <i /><i /><i /><i /><b />
                </span>
              </div>
              <ol className="pl-steps">
                <li data-step>
                  <span className="pl-step-num">01</span>
                  <h3>Scan the counter stand</h3>
                  <p>Customers point their camera at the QR, type a first name and email, and tap Add to Wallet. About twenty seconds.</p>
                </li>
                <li data-step>
                  <span className="pl-step-num">02</span>
                  <h3>It lives in their wallet</h3>
                  <p>No app, no password. The card sits next to their boarding passes, with two bonus stamps to get going.</p>
                </li>
                <li data-step>
                  <span className="pl-step-num">03</span>
                  <h3>Staff tap +1</h3>
                  <p>Your barista scans the card with any phone. Three seconds, and the new stamp lands on their phone.</p>
                </li>
                <li data-step>
                  <span className="pl-step-num">04</span>
                  <h3>Then, the punchline</h3>
                  <p>Ten stamps and their phone says the free drink is ready. Staff redeem it with a tap and a fresh card starts.</p>
                </li>
              </ol>
            </div>

            <div className="pl-scene" aria-hidden>
              <div className="pl-poster" data-poster>
                <span className="pl-poster-logo">M&amp;B</span>
                <p className="pl-poster-cafe">Maple &amp; Bean</p>
                <p className="pl-poster-title">Scan for your free stamp card</p>
                <div className="pl-poster-qr"><FakeQr seed={3} /></div>
                <p className="pl-poster-bonus">2 stamps on us</p>
                <p className="pl-poster-by"><PunchlineMark className="pl-poster-mark" /> Punchline</p>
              </div>

              <div className="pl-phone" data-phone>
                <div className="pl-phone-screen">
                  <div className="pl-camera" data-camera>
                    <div className="pl-camera-qr"><FakeQr seed={3} /></div>
                    <span className="pl-camera-frame" />
                    <span className="pl-camera-line" data-scanline />
                    <p className="pl-camera-label">Maple &amp; Bean stamp card</p>
                  </div>
                  <div className="pl-wallet" data-wallet>
                    <p className="pl-wallet-title">Wallet</p>
                    <span className="pl-ghost-pass pl-ghost-pass--1">Transit</span>
                    <span className="pl-ghost-pass pl-ghost-pass--2">Library</span>
                    <div className="pl-wallet-card" data-story-card>
                      <WalletCard stamps={7} id="story" flip />
                    </div>
                  </div>
                  <div className="pl-notif" data-notif>
                    <span className="pl-notif-icon">M&amp;B</span>
                    <span className="pl-notif-text">
                      <b>Maple &amp; Bean</b>
                      Your free drink is ready. Show this card at the counter.
                    </span>
                    <span className="pl-notif-time">now</span>
                  </div>
                </div>
              </div>

              <div className="pl-staff" data-staff>
                <p className="pl-staff-label">Staff · Maple &amp; Bean</p>
                <p className="pl-staff-name">Maya</p>
                <p className="pl-staff-count"><span data-staff-count>7</span> of 10</p>
                <span className="pl-staff-btn" data-staff-btn>
                  <span data-staff-plus>+1 stamp</span>
                  <span data-staff-redeem className="pl-staff-redeem">Redeem free drink</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Dashboard ── */}
        <section className="pl-section pl-dash-section" id="dashboard" aria-labelledby="dash-title">
          <div className="pl-section-head">
            <h2 id="dash-title" className="pl-h2">Know your regulars <em>by name.</em></h2>
            <p className="pl-sub">See who keeps coming back, who&rsquo;s one coffee from a free drink, and who you haven&rsquo;t seen in a while, so you can say hi next time they walk in.</p>
          </div>

          <div className="pl-dash" data-dash>
            <div className="pl-dash-bar">
              <span className="pl-dash-cafe"><span className="pl-card-logo">M&amp;B</span> Maple &amp; Bean</span>
              <span className="pl-dash-note">Example dashboard · last 30 days</span>
            </div>
            <dl className="pl-stats">
              <Stat label="Members" to={214} />
              <Stat label="Came back" to={61} suffix="%" />
              <Stat label="Visits stamped" to={1382} />
              <Stat label="Free drinks given" to={97} />
            </dl>
            <div className="pl-dash-grid">
              <div className="pl-dash-panel">
                <p className="pl-dash-h">Visits per week</p>
                <div className="pl-bars" data-bars>
                  {[38, 46, 41, 55, 62, 58, 71, 80].map((v, i) => (
                    <span key={i} style={{ height: `${v}%` }}><i>{`W${i + 1}`}</i></span>
                  ))}
                </div>
              </div>
              <div className="pl-dash-panel">
                <p className="pl-dash-h">One coffee away</p>
                <ul className="pl-people">
                  <Person name="Maya" meta="9 of 10" hot />
                  <Person name="Jordan" meta="9 of 10" hot />
                  <Person name="Ahmed" meta="8 of 10" />
                </ul>
              </div>
              <div className="pl-dash-panel">
                <p className="pl-dash-h">Haven&rsquo;t seen in a while</p>
                <ul className="pl-people">
                  <Person name="Priya" meta="23 days" />
                  <Person name="Luc" meta="31 days" />
                  <Person name="Sam" meta="40 days" />
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Done for you ── */}
        <section className="pl-section" id="setup" aria-labelledby="setup-title">
          <div className="pl-section-head">
            <h2 id="setup-title" className="pl-h2">We do the setup. <em>You make the coffee.</em></h2>
          </div>
          <ol className="pl-timeline" data-timeline>
            <span className="pl-timeline-line" data-timeline-line aria-hidden />
            <li data-node>
              <span className="pl-node" aria-hidden>1</span>
              <h3>We build your card</h3>
              <p>Your logo, your colours, your reward. You approve it before anyone sees it.</p>
            </li>
            <li data-node>
              <span className="pl-node" aria-hidden>2</span>
              <h3>We print your counter stand</h3>
              <p>A sturdy A5 stand with your QR, ready to sit next to the till.</p>
            </li>
            <li data-node>
              <span className="pl-node" aria-hidden>3</span>
              <h3>We train your team</h3>
              <p>Ten minutes. One PIN, one big button. That&rsquo;s the whole job.</p>
            </li>
          </ol>

          <CardStyles />

        </section>

        {/* ── Notifications: the only two things their phone will ever hear. ── */}
        <section className="pl-section pl-notify-section" id="notifications" aria-labelledby="notify-title">
          <div className="pl-notify">
            <div className="pl-notify-copy">
              <h2 id="notify-title" className="pl-h2">Two taps on the shoulder. <em>That&rsquo;s it.</em></h2>
              <p className="pl-sub">The card updates itself. Their phone buzzes when a stamp lands and when the free drink is ready. Nothing else, ever: no promos, no &ldquo;we miss you&rdquo;, no ads on anyone&rsquo;s lock screen.</p>
              <ul className="pl-notify-facts">
                <li><b>Stamp added</b><span>Within seconds of the tap at the till.</span></li>
                <li><b>Reward ready</b><span>On the tenth stamp, so they come back for it.</span></li>
              </ul>
            </div>

            <div className="pl-lock" data-lock aria-hidden>
              <div className="pl-lock-screen">
                <p className="pl-lock-date">Tuesday 14 October</p>
                <p className="pl-lock-time">8:14</p>
                <div className="pl-lock-stack">
                  <Notif data="reward" title="Maple &amp; Bean" body="Your free drink is ready. Show this card at the counter." time="now" accent />
                  <Notif data="stamp" title="Maple &amp; Bean" body="Stamp added. 9 of 10, one more for a free drink." time="2 days ago" />
                  <Notif data="spam" title="Some other app" body="20% off muffins today only!! 🧁" time="" spam />
                  <Notif data="spam" title="Some other app" body="We miss you! Come back for 2x points." time="" spam />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Pricing: a punched ticket ── */}
        <section className="pl-section pl-pricing" id="pricing" aria-labelledby="price-title">
          <div className="pl-section-head">
            <h2 id="price-title" className="pl-h2">One price. <em>No surprises.</em></h2>
          </div>
          <div className="pl-ticket" data-ticket>
            <div className="pl-ticket-stub">
              <p className="pl-ticket-kicker">Pilot</p>
              <p className="pl-ticket-big">60 days free</p>
              <p className="pl-ticket-small">No card details. If it&rsquo;s not bringing people back, we part as friends.</p>
              <span className="pl-ticket-punch" data-punch aria-hidden />
            </div>
            <div className="pl-ticket-main">
              <p className="pl-ticket-kicker">Then</p>
              <p className="pl-price"><span className="pl-price-cur">CA$</span>39<span className="pl-price-per">/month</span></p>
              <ul className="pl-ticket-list">
                <li>Setup, counter stand and staff training</li>
                <li>Apple Wallet and Google Wallet</li>
                <li>Unlimited customers and stamps</li>
                <li>Owner dashboard and staff scanner</li>
                <li>Cancel any time, keep your customer list</li>
              </ul>
              <a href={PILOT_HREF} className="pl-btn">Start a free 60-day pilot</a>
            </div>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section className="pl-section pl-faq" id="faq" aria-labelledby="faq-title">
          <div className="pl-section-head">
            <h2 id="faq-title" className="pl-h2">Questions owners ask.</h2>
          </div>
          <div className="pl-faq-list">
            <Faq q="Do my customers need to download an app?" a="No. They scan the QR on your counter stand, type a first name and email, and the card goes straight into Apple Wallet or Google Wallet." />
            <Faq q="Do I need a scanner or a tablet?" a="No. Staff use any phone with a camera. They open the staff page with a PIN, point it at the customer's card and tap +1." />
            <Faq q="Does it work on Android?" a="Yes. iPhones get an Apple Wallet card, Android phones get a Google Wallet card. Same stamps, same rewards." />
            <Faq q="What happens after the 60 days?" a="If you're happy, it's CA$39 a month. If not, we switch it off and send you your customer list. No contract either way." />
            <Faq q="Will my customers get spammed?" a="No. Their phone only ever hears from us twice: when a stamp is added and when a reward is ready. Offers by email only go to people who ticked the box." />
            <Faq q="Where is customer data stored?" a="In a Canadian data centre. Every customer belongs to your café, and you can export the list any time." />
            <Faq q="What if someone loses their phone?" a="Their card is tied to their email, so we can send it again. You can also fix anyone's stamps from your dashboard." />
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section className="pl-final" data-final aria-labelledby="final-title">
          <PunchlineMark className="pl-final-mark" parts />
          <h2 id="final-title" className="pl-final-title">Let&rsquo;s get your regulars counting.</h2>
          <p className="pl-final-sub">Free for 60 days. We set it up, you serve the coffee.</p>
          <a href={PILOT_HREF} className="pl-btn pl-btn--paper">Book a 15-minute call</a>
        </section>
      </main>

      <footer className="pl-footer">
        <div className="pl-footer-inner">
          <span className="pl-brand"><PunchlineMark className="pl-brand-mark" /> Punchline</span>
          <nav aria-label="Footer">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/login">Sign in</Link>
            <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
          </nav>
          <p>Made in Canada. Apple Wallet is a trademark of Apple Inc. Google Wallet is a trademark of Google LLC.</p>
        </div>
      </footer>

      <LandingMotion />
    </div>
  );
}

function Stat({ label, to, suffix = "" }: { label: string; to: number; suffix?: string }) {
  return (
    <div className="pl-stat">
      <dt>{label}</dt>
      <dd>
        <span data-countup={to}>{to.toLocaleString("en-CA")}</span>
        {suffix}
      </dd>
    </div>
  );
}

function Person({ name, meta, hot = false }: { name: string; meta: string; hot?: boolean }) {
  return (
    <li className={hot ? "is-hot" : undefined}>
      <span className="pl-avatar" aria-hidden>{name[0]}</span>
      <span className="pl-person-name">{name}</span>
      <span className="pl-person-meta">{hot ? <CupGlyph /> : null}{meta}</span>
    </li>
  );
}

function Notif({ data, title, body, time, accent = false, spam = false }: { data: string; title: string; body: string; time: string; accent?: boolean; spam?: boolean }) {
  return (
    <div className={`pl-n${accent ? " pl-n--accent" : ""}${spam ? " pl-n--spam" : ""}`} data-notif-item={data}>
      <span className="pl-n-icon">{spam ? "?" : "M&B"}</span>
      <span className="pl-n-text">
        <b>{title}</b>
        {body}
      </span>
      {time ? <span className="pl-n-time">{time}</span> : null}
      {spam ? <span className="pl-n-slash" aria-hidden /> : null}
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="pl-faq-item">
      <summary>
        <span>{q}</span>
        <span className="pl-faq-icon" aria-hidden />
      </summary>
      <p>{a}</p>
    </details>
  );
}

function WalletGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="pl-chip-icon" aria-hidden>
      <rect x="2" y="4" width="16" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2 8h16" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="14" cy="12" r="1.3" fill="currentColor" />
    </svg>
  );
}
