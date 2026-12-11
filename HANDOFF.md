# HANDOFF.md - working state for the next engineer/agent

Read this first, then `README.md`. This file is the state of the project as of the last session, including what is verified and what is not. Do not trust the summary alone: run the app. If you are an agent resuming this work, the last three sections tell you what a judge still needs and how to continue from here.

## What NairaLink is

A merchant checkout where the merchant prices in Nigerian naira and the customer pays with any supported Solana token. Merchant settles in USDC into their own wallet. Built for the CoinGecko x Superteam "Long Tail" hackathon, Consumer track.

The product bet: a Lagos shop cannot ask a customer to "send 25.84 USDC" when the customer holds SOL. NairaLink quotes the customer's token at checkout against real CoinGecko market data and settles USDC.

## Current status

Works and has been exercised through the real UI:

- Landing page with a live indicative quote from CoinGecko (`/api/preview`).
- Merchant signup (business name + Solana payout wallet) -> dashboard.
- Creating a checkout link (NGN amount + note) -> share sheet with QR and `/pay/:id` URL.
- Checkout quote: verdict go/caution/blocked, token picker, real cost, locked rate, 90s TTL.
- Sandbox demo invoice at `/pay/demo` with simulated settlement.
- Production build (`npm run build`) and a production `npm start` serving SPA + API.
- Vercel deployment shape: `vercel.json` + `api/index.ts` serverless entry.

Positioning and copy pass (latest session) - this is deliberate, do not undo it:

- The product is presented as a merchant checkout, not as a hackathon demo. Hackathon badges, "Coingecko API x Superteam" eyebrows and "built for the hackathon" footer copy were removed from the UI.
- Every number that was hardcoded in marketing copy was deleted, because it was not live data and a judge could disprove it: "412 sellers this hour", "0.4% total cost", "$16.1M pool depth", "184.62 USDC settled this week", "0.02% price impact", "Rate locked 0:58". The landing card is now labelled EXAMPLE / Illustration / indicative and the only live figures on it come from `/api/preview`.
- Jargon was reduced on the surfaces a first-time payer sees: "Sign once on Solana" -> "Approve in your wallet", "Any Solana token" -> "Supported tokens", "Live CoinGecko price" -> "Live market price", "Sandbox checkout" -> "Test payment. Live prices; settlement is simulated. No funds move."
- The word "sandbox" no longer appears in any user-facing string. It was replaced with "test payment", "sample payment" or "test checkout" across `Checkout`, `Home`, `Wallet`, `Dashboard`, `ReceiptCard`, `MerchantSetup`, `ShareInvoiceSheet` and the server-side check label in `server/quote.ts`. Internal identifiers (`invoice.sandbox`, `/api/sandbox/*`, `SANDBOX-` signature prefix) are unchanged on purpose - do not rename those, the prefix is how sandbox payments are recognised.
- Verdict wording was rewritten for a newcomer: "The exit is real. You can pay." -> "You can pay with this token.", "We can't settle this cleanly." -> "This token can't settle cleanly right now.", "Can't settle this" pill -> "Can't pay with this". "No custody" / "You sign once. No custody." was replaced with plain phrasing about approving in your own wallet.
- The landing card's dead `Pay` button is now a real link to `/pay/demo`, and the hero secondary CTA reads "Try a sample payment".
- CoinGecko attribution is still required and is kept in exactly two quiet places: the site footer link and the per-quote sources block in `QuotePanel`. Do not delete either to make the UI cleaner.
- The honesty labels matter: the app has a sandbox path (live prices, simulated settlement) and a live path (wallet signature + on-chain verification). Never let copy blur them.

Verified in that session: `npx tsc --noEmit` clean, `npm run build` clean, and both `/` and `/pay/demo` re-checked in a browser - live naira rate rendering, no console errors, and `grep` confirms no user-facing "sandbox", "custody", "hackathon" or fabricated metric remains.

NOT verified / known gaps - read these before claiming the product is live:

1. **A real wallet payment has never completed.** The test browser has no Phantom/Solflare extension, so `prepare` + browser signing + on-chain `confirm` has never run end to end with real funds. `/verify-signature.html` exists to test the injected-wallet path in a real browser.
2. **No tests.** `npm test` currently runs zero tests.
3. **No auth.** Anyone holding a merchant id can read that merchant's invoices/payments. Fine for a demo, not for real merchants.
4. **Storage is per-instance.** Local JSON file in dev; on Vercel it falls back to `/tmp` unless Upstash/Vercel KV env vars are set.
5. **No SSR/meta management.** Link previews on WhatsApp show the generic title.

## Architecture

One Express app serves the API. In dev, Vite proxies `/api` to it. In production/Vercel the same app also serves the built SPA from `dist/`.

```
src/            React 19 + React Router 7 app (Vite 6)
  pages/Home.tsx        landing + live example quote
  pages/Checkout.tsx    /pay/:id - the main surface
  pages/Dashboard.tsx   /dashboard/:merchantId - links, stats, payments
  pages/Wallet.tsx      connected wallet portfolio
  components/QuotePanel, TokenPicker, ReceiptCard, ShareInvoiceSheet, ...
  lib/api.ts            typed API client, ApiError
  lib/wallet.tsx        injected wallet (Phantom/Solflare/Backpack) adapter
  lib/demo-wallet.ts    deterministic burner wallet, dev only
server/
  index.ts      routes, view shaping, static SPA serving, error handler
  coingecko.ts  rate + token info + onchain prices + pools, cached, attribution
  quote.ts      buildQuote + preparePayment (the core logic)
  quote-math.ts pure math: impact, fees, ceil division, verdict
  jupiter.ts    Jupiter lite-api ExactOut quote and swap instruction
  solana.ts     connection, mint security, USDC ATA, payment verification
  portfolio.ts  wallet holdings priced in NGN
  store.ts      merchants/invoices/payments, JSON file or KV backend
  config.ts     env parsing, plan detection, constants
  fixtures.ts   sandbox fallbacks (only used when CoinGecko is down)
shared/types.ts shared API contract
api/index.ts    Vercel entry, exports the same Express app
```

## How the quote works (`server/quote.ts`)

1. `getRate()` - CoinGecko `/simple/price` for USDC and USDT in NGN, takes the midpoint. Cached; if CoinGecko fails the cache serves a stale copy, and if there is nothing at all `source: "fallback"`.
2. Non-sandbox quotes **fail closed** when the rate is stale or fallback (`RATE_UNAVAILABLE`, 503). Never guess a price.
3. Convert NGN to USD, compute what the merchant must receive in USDC (`ceil` to 6 decimals plus a 0.4% safety buffer).
4. Price the customer's spend against pool reserves with constant product, 0.3% pool fee, then derive `impactPct`.
5. Checks -> verdict: `blocked` if a hard check fails (no price, reserve too small, unsafe mint), `caution` on high impact, else `go`.
6. Quote TTL is 90s; `prepare` re-reads the quote by id and refuses expired ones.

CoinGecko endpoints used: `/simple/price` (NGN rate), `/simple/networks/solana/token_price` (spend-token USD price), `/onchain/.../pools` (depth, buys/sells, age) with the public GeckoTerminal host as the keyless path.

## How payment works

- `POST /api/invoices/:id/prepare` with `{quoteId, wallet}` returns a base64 transaction. Direct USDC transfer to the merchant ATA, or a Jupiter swap whose destination is that ATA.
- The browser signs with the injected wallet (`signAndSendTransaction`).
- `POST /api/invoices/:id/confirm` with the signature re-reads the transaction and verifies the merchant's USDC balance delta. The client is never trusted.
- Sandbox invoices skip the chain entirely and record a `SANDBOX-*` signature.

## API surface

`GET /api/config`, `GET /api/health`, `GET /api/rate`, `GET /api/preview?ngn=`, `GET /api/sandbox/bootstrap`, `POST /api/sandbox/reset`, `POST /api/merchants`, `GET /api/merchants/:id`, `GET /api/merchants/:id/invoices`, `POST /api/merchants/:id/invoices`, `GET /api/merchants/:id/payments`, `GET /api/invoices/:id`, `GET /api/invoices/:id/quote?token=`, `GET /api/wallet/:owner/portfolio`, `POST /api/invoices/:id/prepare`, `POST /api/invoices/:id/confirm`.

Errors are `{ error: { code, message } }`; the web client surfaces `code` and `message`.

## Run it

```bash
npm install
npm run dev        # API :8787, web :5173
npm run build      # typecheck + bundle
npm start          # single server :8787
```

No `.env` is required; the app runs on the free CoinGecko public tier. See `.env.example` for keys, RPC and KV storage.

## Deploy

`vercel.json` runs `vite build`, publishes `dist/`, and mounts the API function from `api/index.ts` with `/api/:path*` rewrites. Recommended env vars: `COINGECKO_API_KEY` + `COINGECKO_PLAN=demo`, `SOLANA_RPC_URL`, optional `KV_REST_API_URL` + `KV_REST_API_TOKEN` for persistence.

## Gotchas already paid for

- `tsc --noEmit` and full `vite build` both take minutes on this machine. Run them in the background instead of waiting on a foreground call.
- Never `app.listen` unconditionally in `server/index.ts`: on Vercel the module is imported as a function. The direct-run guard handles this.
- With `NODE_ENV=production` (what `npm start` and Vercel set) the store falls back to a JSON file; on Vercel the filesystem is read-only except `/tmp`, hence `STORE_PATH` defaulting there.
- The `₦` glyph overhangs its advance width in Instrument Serif. `src/components/NairaAmount.tsx` isolates it in a small sans span; do not replace it with a plain font string.
- CoinGecko public tier rate-limits aggressively. A burst of quote refreshes can make `/api/health` report `source: "fallback"`, which makes real quotes fail closed with `RATE_UNAVAILABLE`. Adding a key fixes it.

## What I would do next, in order

1. Run one real payment end to end with Phantom on a funded mainnet wallet (or switch to devnet by making `solana.ts` RPC+mint configurable) and fix whatever breaks.
2. Add `COINGECKO_API_KEY` (demo plan) to fix rate-limit flakes during judging.
3. Persist the store with Upstash so a deploy survives restarts.
4. Add tests for `quote-math.ts` and `buildQuote` verdicts - pure functions, cheap to cover.
5. Add a minimal merchant secret/token so dashboards are not guessable by id.

## The questions a judge is really asking, and our answer

Answer these in the 3-minute video and the README. Each one is a pass/fail in the rubric.

| Judge's question | Our answer today | Evidence / gap |
| --- | --- | --- |
| Is this a real problem for a specific person? | A Nigerian merchant prices in naira; their customer holds SOL/WIF/JUP. Converting first costs a spread and a wait. | Strong. Say it in one sentence with the caterer example. |
| Would that person use it next week? | Not yet - no real payment has completed and no merchant has used it. | Gap: run one real mainnet payment and record it. |
| Is CoinGecko data doing work, or is it decoration? | It is the product: the naira rate, the token price and the pool depth decide the quote and can block the payment. | Good. Show the sources block expanding live. |
| Could a wrapper do this? | A wrapper shows a price. We fail closed: stale rate = no quote, thin pool = caution, unsafe mint authority = blocked. | Gap: demonstrate a `blocked` token on screen. |
| Is Solana integration meaningful? | Non-custodial. The payer signs; we verify the merchant's USDC delta on-chain before issuing a receipt. | Gap: unproven end to end (see gap 1). |
| Does it run from the README? | Yes for the demo path. | Verify on a clean machine, not this one. |
| Can a newcomer use it without help? | Naira first everywhere, one input, one button, no charts. | Gap: mobile-width pass and wallet-install flow were only partly exercised. |

## Moving this project to another machine or agent

What transfers through git: all source, `README.md`, `HANDOFF.md`, `vercel.json`, `api/index.ts`, `.env.example`.

What does **not** transfer (intentionally gitignored): `.env` (no keys were ever committed), `data/store.json` (local demo state), `node_modules/`, `dist/`, `.npm-cache/`.

To resume: `npm install && npm run dev`. It runs on the free CoinGecko public tier with no keys; re-enter anything from `.env.example` the new environment needs. The demo invoice seeds as `open` on a fresh checkout, so `/pay/demo` always starts with a live quote.
