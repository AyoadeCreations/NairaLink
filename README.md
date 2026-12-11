# NairaLink

Merchants price in naira. Customers pay with a supported Solana token they already hold. The merchant is paid in USDC, straight to their own wallet.

NairaLink is the checkout layer between a naira shop and a Solana wallet: it quotes a live naira rate, prices the swap against real pool depth, refuses trades that are unsafe, and verifies the payment on-chain before issuing a receipt.

## What it does

**For the merchant** - create a store with a Solana payout address, set a naira price, share one link. No custody: USDC lands in the merchant's wallet, never in ours.

**For the payer** - open the link, see the price in naira, pick a token in the wallet, review the estimated cost, approve in your wallet.

## CoinGecko does the pricing

CoinGecko is not decoration here - it is the price oracle for every quote:

| Call | Used for |
| --- | --- |
| `/simple/price` (USDC + USDT -> NGN) | The naira rate. Mid-point of both stablecoins, so one bad print cannot move a price. |
| `/simple/networks/solana/token_price` | USD price of the token the customer wants to spend. |
| `/onchain/networks/solana/tokens/{mint}/pools` | Pool depth, pool age, 1h buys/sellers - the data behind the go / caution / blocked verdict. |
| public GeckoTerminal fallback | Degraded mode when a keyed pool lookup fails. |

The quote engine converts NGN to USD, prices the trade against pool reserves (constant product + 0.3% fee + 0.4% buffer), then labels it **go**, **caution**, or **blocked** from price impact and pool depth. A stale or missing rate fails the quote rather than guessing.

Runs on the free public tier with no key. Adding `COINGECKO_API_KEY` switches it to the keyed tiers with no code change.

## Solana does the money

- Merchant payouts are a plain USDC SPL account - no vault, no approver.
- Swaps go through Jupiter's ExactOut so the merchant receives exactly the quoted USDC.
- Payment is confirmed by reading the merchant's USDC balance delta on mainnet, not by trusting the client.

`/pay/demo` is a **sandbox**: the same live prices and the same quote engine, with settlement simulated (signatures are prefixed `SANDBOX-`). No funds move.

## Run locally

```bash
npm install
npm run dev          # API on :8787, web on :5173
```

Open http://localhost:5173. Everything works with no `.env` - copy `.env.example` to `.env` only when you want to add a key or a private RPC.

```bash
npm run build        # typecheck + production bundle
npm start            # single server on :8787 serving API + built web app
```

## Deploy to Vercel

Already configured: `vercel.json` builds the Vite app to `dist/` and mounts the Express API as a function through `api/index.ts`. Local dev, a single Node server, and Vercel all run the same Express app.

**Option A - dashboard (no CLI):**

1. Push this folder to a GitHub repo.
2. On vercel.com, **Add New -> Project** and import the repo.
3. Framework preset **Vite**, build command `vite build`, output directory `dist`. Leave the rest as-is.
4. Add whichever environment variables you need (all optional, see below), then **Deploy**.

**Option B - CLI:**

```bash
npx vercel          # preview deployment, logs you in
npx vercel --prod   # production
```

### Recommended environment variables

| Name | Why |
| --- | --- |
| `COINGECKO_API_KEY` + `COINGECKO_PLAN=demo` | Keyed free tier: much higher rate limits than the public tier. Strongly recommended for a live demo. |
| `SOLANA_RPC_URL` | Helius/QuickNode instead of the rate-limited public mainnet RPC. Needed for reliable payment verification in a live demo. |
| `KV_REST_API_URL` + `KV_REST_API_TOKEN` | Optional persistent store (Upstash / Vercel KV). Without it, data lives in `/tmp` and resets. |
| `JUPITER_API_KEY` | Optional higher swap rate limits. |

### Before you share the link

- **Storage is per-instance.** Without the KV variables, merchants and invoices are written to `/tmp` and can vanish between invocations or on redeploy. For a judged demo either add Upstash (free tier, two env vars, no code change) or create the demo store just before presenting.
- **Serverless timeouts.** `vercel.json` sets `maxDuration: 60`. Quoting and verification call CoinGecko, Jupiter and Solana RPC; on the Hobby plan with the public RPC a quote can time out.
- **The payment path needs a real wallet.** The prepared transaction is signed in the browser by Phantom/Solflare/Backpack. Nothing in this repo can sign for a user, so run one true end-to-end payment by hand before demoing.

## 60-second demo script

1. **Home** - a live naira quote priced from CoinGecko.
2. **Start a store** - name and Solana payout address - dashboard.
3. **New link** - 35,000 NGN - share sheet with QR and `/pay/...` URL.
4. Open the link - naira amount, token picker, estimated cost, verdict.
5. `/pay/demo` - press pay - receipt built from the locked quote.

## Project layout

```
server/        Express API: quotes, CoinGecko, Jupiter, Solana verification, store
shared/        Types shared by API and web
src/           React app (Vite): landing, checkout, merchant dashboard
api/index.ts   Vercel function entry - the same Express app
```

## Attribution

Prices and market data by [CoinGecko](https://www.coingecko.com). Swaps by [Jupiter](https://jup.ag). Settlement on [Solana](https://solana.com).
