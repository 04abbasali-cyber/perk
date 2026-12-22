<div align="center">

# Punchline

**Digital stamp cards for independent Canadian cafés, delivered to Apple Wallet and Google Wallet.**

</div>

---

A café puts a QR stand on the counter. Customers scan it, enter a first name and email, and save the café's stamp card to their phone's wallet. No app. Staff scan the card to add a stamp; the pass updates on the customer's phone within seconds. Ten stamps earn a free drink, and new cards start with two. The owner gets a dashboard of who's coming back.

Punchline is done-for-you: we set up each café, print the counter stand and train the staff. Free 60-day pilot, then CA$39/month.

Built on [Perk](https://github.com/prasanthsasikumar/perk) by Prasanth Sasikumar (open source, used with permission).

## How it works

- **Shops** sign in with a magic link (Auth.js + Resend), run a 2-minute onboarding, and print an A4 poster with their QR.
- **Customers** scan the poster → one tap adds the card to Apple Wallet, Google Wallet, or a web card. Cards are anonymous; an optional email backs them up.
- **Staff** open a PIN-gated scanner on any phone: scan the pass (or type its short code), tap **+1 stamp** or **Redeem**. Every stamp is pushed to the customer's wallet pass within seconds.
- **Offers**: an owner can put one offer at a time on the cards of customers who turned offers on (double stamps, a free extra or a message), at most two in any 30 days. It alerts their phone and comes off the card after its last day.
- Only staff can add stamps. Customers can't stamp their own card.
- Every stamp, reward, redemption and adjustment is an append-only event with a source and timestamp — a ledger, not a counter.
- Rewards can be tiered: bonus rewards part-way along the card (e.g. a free coffee at 5 stamps) plus the final reward that resets the card (e.g. a gelato at 10). Banked rewards are redeemed by name.

## Stack

Next.js 16 (App Router) · React 19 · Tailwind 4 · Drizzle ORM + Postgres (Supabase in prod, `@electric-sql/pglite` in tests) · Auth.js v5 magic links via Resend · `passkit-generator` + APNs for Apple Wallet · Google Wallet Objects API · Supabase Storage for logos · Vitest · Playwright.

- Brand: bottle green `#1F4D3A`, paper `#F7F2E9`, brick `#B5452C`; Fraunces + Instrument Sans. Tokens live in `app/globals.css` (app) and `app/(marketing)/marketing.css` (landing page). The café's own colours go on its card; ours stay around it.
- Design spec: [`docs/superpowers/specs/2026-08-31-perk-v1-design.md`](docs/superpowers/specs/2026-08-31-perk-v1-design.md)
- Implementation plan: [`docs/superpowers/plans/2026-08-31-perk-v1.md`](docs/superpowers/plans/2026-08-31-perk-v1.md)
- Manual test checklist: [`docs/manual-testing.md`](docs/manual-testing.md)

## Local development

```bash
npm install
cp .env.example .env            # fill in DATABASE_URL at minimum
npm run db:migrate              # applies drizzle/ migrations
npm run dev                     # http://localhost:3000
```

- **Database:** any Postgres works locally (`brew install postgresql@17 && brew services start postgresql@17 && createdb punchline`). For Supabase use the *Transaction pooler* URL (port 6543); the client already sets `prepare: false`.
- **Email:** leave `AUTH_RESEND_KEY` empty and magic links / card-backup links are printed to the dev server console.
- **Wallets:** keep `WALLET_DRY_RUN=1` locally. Apple routes return the unsigned `pass.json`, Google/APNs calls are logged instead of sent. The web card works fully.
- **Logos:** need `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` and a public bucket named `logos`.

## Tests

```bash
npm test          # Vitest — domain, queries, security, wallet builders (in-memory Postgres via pglite)
npm run typecheck # next typegen && tsc
npm run e2e:seed && npm run e2e  # Playwright smoke test against the dev server
```

## Wallet setup

### Apple Wallet
1. In the Apple Developer portal create a **Pass Type ID** (e.g. `pass.cafe.punchline.card`) and a certificate for it. Export the cert + private key as PEM; download Apple's **WWDR G4** intermediate.
2. Create an **APNs Auth Key** (`.p8`) — used to tell devices a pass changed.
3. Base64-encode each PEM into `APPLE_PASS_CERT_PEM`, `APPLE_PASS_KEY_PEM`, `APPLE_WWDR_PEM`, `APNS_KEY_PEM`. Set `APPLE_TEAM_ID`, `APPLE_PASS_TYPE_ID`, `APNS_KEY_ID`, `APNS_TEAM_ID`.
4. `NEXT_PUBLIC_APP_URL` must be public HTTPS — passes embed `${APP_URL}/api/wallet/apple` as their web service.

### Google Wallet
1. Create a Google Cloud project, enable the **Google Wallet API**, create a service account and JSON key.
2. In the [Google Pay & Wallet Console](https://pay.google.com/business/console) create an issuer account and invite the service account as a Developer under **Users**. New issuers start in **demo mode** until Google approves publishing.
3. Set `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_EMAIL`, `GOOGLE_WALLET_SA_KEY_PEM` (base64 of the key's `private_key` field).

## Deploy (Vercel)

Import the repo, set every variable from `.env.example` (unset `WALLET_DRY_RUN`), and point `DATABASE_URL` at Supabase's transaction pooler. Run migrations against the production database once. Native modules (`sharp`, `@resvg/resvg-js`, `passkit-generator`) are already marked as server externals in `next.config.ts`.

## Project layout

```
app/            routes — (marketing), login, onboarding, dashboard/*, [slug]/{card,scan,staff}, api/*
lib/db          Drizzle schema, client, queries (every function takes shopId first)
lib/domain      card lifecycle: create / stamp / redeem / adjust — transactional, event-sourced
lib/wallet      WalletProvider interface; apple.ts (+ apns.ts), google.ts, strip-image.ts
lib/security    HMAC scan tokens, staff cookie signing, DB-backed rate limits, short codes
components/     UI primitives, StampGrid, QR, wallet buttons
drizzle/        SQL migrations · tests/ Vitest · e2e/ Playwright
```
