# NairaLink

Solana merchant checkout: the merchant prices in Nigerian naira, the customer pays with a supported
Solana token, the merchant receives USDC directly in their own wallet. Built for the CoinGecko x
Superteam "Long Tail" hackathon, Consumer track.

**Before you change anything, read `HANDOFF.md`.** It records what is verified, what is not, the
architecture, the quote algorithm and the remaining work. Do not restate it here.

## Commands

```bash
npm install
npm run dev        # API :8787, web :5173 (Vite proxies /api)
npm run build      # tsc --noEmit && vite build
npm start          # single production server :8787
npm test           # currently runs ZERO tests - do not treat a green run as verification
```

`typecheck` and `build` each take a minute or more on this machine. Run them in the background.

## Non-negotiables

1. **Never invent a number in UI copy.** No hardcoded "412 sellers", "0.4% total cost", "$16.1M
   liquidity", "184.62 USDC settled". Static examples must be labelled example / illustration /
   indicative. This was cleaned once already; do not reintroduce it.
2. **CoinGecko attribution stays.** One footer link (`AttributionBadge` in `src/components/Modal.tsx`)
   and one sources block inside `QuotePanel`. Required by the sponsor, not optional polish.
3. **Quotes fail closed.** If the naira rate is stale or came from the fallback, a non-sandbox quote
   returns `RATE_UNAVAILABLE` (503). Never guess a price to keep a payment moving.
4. **Sandbox vs live stays visible.** Sandbox = live prices, simulated settlement, `SANDBOX-` prefixed
   signature, no funds move. Never write copy that implies a sandbox payment settled on-chain.
5. **Never commit keys.** `.env` and `data/store.json` are gitignored. No API key, RPC credential or
   KV token goes into the repo, logs, README or screenshots.
6. **The client is not trusted.** For a live (non-sandbox) invoice, `POST /api/invoices/:id/confirm` must
   verify the USDC delta on-chain before marking it `paid`. Sandbox invoices are the only exception,
   and they are force-tagged with a `SANDBOX-` signature.

## Known traps

- `server/index.ts` must not call `app.listen` unconditionally; Vercel imports it as a function.
- On Vercel the filesystem is read-only except `/tmp`, so `STORE_PATH` defaults there and data is
  ephemeral unless the KV env vars are set.
- The `₦` glyph overhangs its advance width in Instrument Serif. `src/components/NairaAmount.tsx`
  isolates it; do not replace that component with a plain font string.
- CoinGecko's public tier rate-limits hard. A burst of quote refreshes pushes the rate into
  `source: "fallback"`, which (by rule 3) blocks real quotes. A demo key fixes it.
- `getBestPool` must prefer USDC/USDT-quoted pools; CoinGecko otherwise returns brand-new junk
  pairs for SOL and a healthy token gets flagged.

## What actually wins this

Not more features. Three things, in this order:

1. One **real** mainnet payment, signed in Phantom, verified on-chain, recorded on video.
2. One **blocked** token shown honestly at checkout, proving the data does the deciding.
3. `npm test` covering `server/quote-math.ts` and the verdict logic, plus a README a judge can run
   cold on their own machine.
