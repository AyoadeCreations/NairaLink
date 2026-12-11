import { randomBytes } from "node:crypto";
import {
  MAX_IMPACT_PCT,
  MIN_POOL_RESERVE_USD,
  QUOTE_TTL_MS,
  SAFETY_BUFFER,
  SWAP_SLIPPAGE_BPS,
  TRUSTED_TOKENS,
  USDC_MINT,
  WARN_IMPACT_PCT,
  WSOL_MINT,
} from "./config";
import {
  getBestPool,
  getLastGoodRate,
  getRate,
  getTokenInfo,
  getTokenPrices,
  type Pool,
} from "./coingecko";
import { FIXTURES, FIXTURE_RATE } from "./fixtures";
import { getMintSecurity } from "./solana";
import { buildJupiterSwap, getJupiterQuote, routeLabel } from "./jupiter";
import {
  ceilDivision,
  estimateImpactPct,
  formatAmount,
  ngnToUsd,
  rawToNumber,
  requiredSpendUsd,
  usdcRawFromUsd,
  verdictFromChecks,
} from "./quote-math";
import type { Invoice } from "./store";
import type { MarketRate, Quote, QuoteCheck, QuoteToken } from "../shared/types";

export class QuoteError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "QuoteError";
    this.code = code;
    this.status = status;
  }
}

const quoteStore = new Map<string, Quote>();

function remember(quote: Quote): Quote {
  quoteStore.set(quote.id, quote);
  if (quoteStore.size > 500) {
    const now = Date.now();
    for (const [key, value] of quoteStore) {
      if (value.expiresAt < now) quoteStore.delete(key);
    }
  }
  return quote;
}

export function getRememberedQuote(id: string): Quote | null {
  return quoteStore.get(id) ?? null;
}

const networkFeeUsd = 0.003;

const compactUsd = (value: number): string =>
  value >= 1_000_000
    ? `$${(value / 1_000_000).toFixed(1)}M`
    : value >= 1_000
      ? `$${Math.round(value / 1_000)}k`
      : `$${value.toFixed(0)}`;

const check = (
  id: string,
  label: string,
  detail: string,
  status: QuoteCheck["status"]
): QuoteCheck => ({ id, label, detail, status });

function poolFromFixture(mint: string): Pool | null {
  const fixture = FIXTURES[mint];
  if (!fixture) return null;
  return {
    address: fixture.poolAddress,
    name: fixture.poolName,
    dex: "fixture",
    baseMint: mint,
    quoteMint: null,
    basePriceUsd: fixture.priceUsd,
    quotePriceUsd: null,
    reserveUsd: fixture.reserveUsd,
    createdAt: null,
    ageHours: fixture.poolAgeHours,
    feePct: fixture.feePct,
    h24: { buys: 0, sells: 0, buyers: 0, sellers: 0 },
    h1: {
      buys: fixture.buys1h,
      sells: fixture.sellers1h,
      buyers: fixture.buys1h,
      sellers: fixture.sellers1h,
    },
    priceChangeH24: fixture.priceChangeH24,
    volumeH24Usd: 0,
    fetchedAt: Date.now(),
    stale: true,
  };
}

function buildToken(input: {
  mint: string;
  info: Awaited<ReturnType<typeof getTokenInfo>>;
  priceUsd: number;
  pool: Pool | null;
  route?: string | null;
}): QuoteToken {
  const trusted = TRUSTED_TOKENS[input.mint];
  const fixture = FIXTURES[input.mint];
  return {
    mint: input.mint,
    name: input.info?.name || fixture?.name || trusted?.name || "Unknown token",
    symbol: input.info?.symbol || fixture?.symbol || trusted?.symbol || input.mint.slice(0, 4),
    image: input.info?.image || fixture?.image || null,
    decimals: input.info?.decimals ?? fixture?.decimals ?? 9,
    priceUsd: input.priceUsd,
    trusted: Boolean(trusted),
    poolAddress: input.pool?.address ?? null,
    poolName: input.pool?.name ?? null,
    poolAgeHours: input.pool?.ageHours ?? null,
    reserveUsd: input.pool?.reserveUsd ?? null,
    sellers1h: input.pool?.h1.sellers ?? null,
    buys1h: input.pool?.h1.buys ?? null,
    priceChangeH24: input.pool?.priceChangeH24 ?? null,
    feePct: input.pool?.feePct ?? 0.3,
    route: null,
  };
}

function rateChecks(rate: MarketRate, sandbox: boolean): QuoteCheck[] {
  const stale = rate.source === "fallback" || rate.stale;
  return [
    check(
      "rate",
      "Naira rate",
      stale
        ? sandbox
          ? "Using a cached test rate — live rate unavailable."
          : "We could not lock a live naira rate."
        : `₦${rate.ngnPerUsd.toLocaleString("en-NG", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} per $1, from CoinGecko.`,
      stale ? (sandbox ? "warn" : "bad") : "good"
    ),
  ];
}

function marketChecks(input: {
  quoteToken: QuoteToken;
  spendUsd: number;
  impactPct: number;
  usdcTarget: number;
  sandbox: boolean;
  marketStale: boolean;
}): QuoteCheck[] {
  const { quoteToken: token, impactPct, spendUsd } = input;
  const checks: QuoteCheck[] = [];
  const reserve = token.reserveUsd ?? 0;

  checks.push(
    check(
      "price",
      "Live token price",
      input.marketStale
        ? `$${token.priceUsd.toPrecision(4)} — cached CoinGecko data.`
        : `$${token.priceUsd.toPrecision(4)} from CoinGecko.`,
      input.marketStale ? "warn" : "good"
    )
  );

  if (reserve >= 250_000) {
    checks.push(
      check(
        "liquidity",
        "Pool depth",
        `${compactUsd(reserve)} available in the deepest ${token.poolName || "pool"}.`,
        "good"
      )
    );
  } else if (reserve >= MIN_POOL_RESERVE_USD) {
    checks.push(
      check(
        "liquidity",
        "Pool depth",
        `Only ${compactUsd(reserve)} in liquidity. Enough for this payment, but thin.`,
        "warn"
      )
    );
  } else {
    checks.push(
      check(
        "liquidity",
        "Pool depth",
        reserve > 0
          ? `Only ${compactUsd(reserve)} in liquidity — too thin to settle safely.`
          : "No pool liquidity found for this token.",
        "bad"
      )
    );
  }

  if (impactPct > MAX_IMPACT_PCT) {
    checks.push(
      check(
        "impact",
        "Price impact",
        `Selling this size would move the price about ${impactPct.toFixed(1)}%. Too expensive.`,
        "bad"
      )
    );
  } else if (impactPct > WARN_IMPACT_PCT) {
    checks.push(
      check(
        "impact",
        "Price impact",
        `About ${impactPct.toFixed(1)}% lost to slippage on the way out.`,
        "warn"
      )
    );
  } else {
    checks.push(
      check(
        "impact",
        "Price impact",
        `About ${impactPct.toFixed(2)}% — negligible for this size.`,
        "good"
      )
    );
  }

  if (token.sellers1h === null) {
    checks.push(check("sellers", "Recent sellers", "No recent trade data for this pool.", "unknown"));
  } else if (token.sellers1h === 0) {
    checks.push(
      check(
        "sellers",
        "Recent sellers",
        token.buys1h && token.buys1h > 0
          ? `${token.buys1h} buys but nobody sold in the last hour. That is a warning sign.`
          : "Nobody sold this token in the last hour.",
        "bad"
      )
    );
  } else if (token.sellers1h < 3) {
    checks.push(
      check(
        "sellers",
        "Recent sellers",
        `Only ${token.sellers1h} wallet${token.sellers1h === 1 ? "" : "s"} sold in the last hour.`,
        "warn"
      )
    );
  } else {
    checks.push(
      check(
        "sellers",
        "Recent sellers",
        `${token.sellers1h} different wallets sold in the last hour.`,
        "good"
      )
    );
  }

  if (token.poolAgeHours === null) {
    checks.push(check("age", "Pool age", "Pool age is unknown.", "unknown"));
  } else if (token.poolAgeHours < 2) {
    checks.push(check("age", "Pool age", "This pool is less than 2 hours old.", "bad"));
  } else if (token.poolAgeHours < 24) {
    checks.push(
      check("age", "Pool age", `This pool is only ${Math.round(token.poolAgeHours)} hours old.`, "warn")
    );
  } else {
    const days = Math.round(token.poolAgeHours / 24);
    checks.push(check("age", "Pool age", `Pool has been live for about ${days} days.`, "good"));
  }

  if (token.priceChangeH24 !== null && token.priceChangeH24 < -35) {
    checks.push(
      check(
        "trend",
        "Last 24 hours",
        `The price is down ${Math.abs(token.priceChangeH24).toFixed(0)}% today.`,
        "warn"
      )
    );
  }

  if (spendUsd > reserve * 0.02) {
    checks.push(
      check(
        "size",
        "Payment size",
        "This payment is more than 2% of the pool. Split it into smaller payments.",
        "bad"
      )
    );
  }

  return checks;
}

async function authorityChecks(mint: string): Promise<QuoteCheck[]> {
  const security = await getMintSecurity(mint);
  if (!security) {
    return [
      check("authority", "Creator controls", "We could not read the mint account to check.", "unknown"),
    ];
  }
  const checks: QuoteCheck[] = [];
  if (security.freezeAuthority) {
    checks.push(
      check(
        "authority",
        "Creator controls",
        "The creator can still freeze token accounts, which can block the pool.",
        "warn"
      )
    );
  }
  if (security.mintAuthority) {
    checks.push(check("mint", "Supply control", "The creator can still mint more tokens.", "warn"));
  }
  if (checks.length === 0) {
    checks.push(
      check("authority", "Creator controls", "No mint or freeze authority. Supply is fixed.", "good")
    );
  }
  return checks;
}

/**
 * The quote is computed, not copied: naira to USD to token size after pool fee,
 * price impact and a buffer. Every step is shown to the payer.
 */
export async function buildQuote(
  invoice: Invoice,
  tokenMint: string,
  options: { sandbox?: boolean } = {}
): Promise<Quote> {
  const sandbox = Boolean(options.sandbox);
  const [rateResult, infoResult, pricesResult, poolResult] = await Promise.all([
    getRate(),
    getTokenInfo(tokenMint).catch(() => null),
    getTokenPrices([tokenMint]).catch(() => ({
      prices: {} as Record<string, number>,
      fetchedAt: 0,
      stale: true,
    })),
    getBestPool(tokenMint).catch(() => ({
      pools: [] as Pool[],
      pool: null,
      fetchedAt: 0,
      stale: true,
    })),
  ]);

  let rate: MarketRate = {
    ngnPerUsd: rateResult.ngnPerUsd,
    fetchedAt: rateResult.fetchedAt,
    stale: rateResult.stale,
    source: rateResult.source,
    attribution: rateResult.attribution,
  };

  const fixture = FIXTURES[tokenMint];
  const trusted = TRUSTED_TOKENS[tokenMint];
  let info = infoResult;
  let pool = poolResult.pool;
  const marketStale = poolResult.stale || pricesResult.stale;
  const dataNotes: string[] = [];

  if (sandbox && rate.source === "fallback") {
    /* Prefer the last rate CoinGecko actually returned over a hard-coded one. */
    const lastGood = await getLastGoodRate();
    rate = {
      ngnPerUsd: lastGood?.ngnPerUsd ?? FIXTURE_RATE,
      fetchedAt: lastGood?.fetchedAt ?? Date.now(),
      stale: true,
      source: "fallback",
      attribution: rate.attribution,
    };
    dataNotes.push("Live rate is briefly unavailable; using a recent CoinGecko rate.");
  }

  if (!sandbox && (rate.source === "fallback" || rate.stale)) {
    throw new QuoteError(
      "RATE_UNAVAILABLE",
      "We can't lock a live naira rate right now. Try again in a minute.",
      503
    );
  }

  if (sandbox && !info && fixture) {
    info = {
      mint: tokenMint,
      name: fixture.name,
      symbol: fixture.symbol,
      decimals: fixture.decimals,
      image: fixture.image,
      coingeckoId: null,
      fetchedAt: 0,
      stale: true,
    };
  }

  if (sandbox && !pool) {
    pool = poolFromFixture(tokenMint);
    if (pool) dataNotes.push("A cached test pool snapshot is being used for this token.");
  }

  const priceUsd =
    pricesResult.prices[tokenMint] ??
    (tokenMint === USDC_MINT || tokenMint === "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
      ? 1
      : undefined) ??
    pool?.basePriceUsd ??
    (sandbox ? fixture?.priceUsd : undefined);

  if (!priceUsd || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    throw new QuoteError(
      "NO_MARKET",
      "CoinGecko has no live price for this token, so we can't quote it safely.",
      422
    );
  }

  const decimals = info?.decimals ?? fixture?.decimals ?? 9;
  const quoteToken = buildToken({ mint: tokenMint, info, priceUsd, pool });
  const usdTarget = ngnToUsd(invoice.amountNgn, rate.ngnPerUsd);
  const expectedUsdcRaw = usdcRawFromUsd(usdTarget);
  const merchantReceivesUsdc = Number(expectedUsdcRaw) / 1_000_000;
  const trustedToken = Boolean(trusted);
  const direct = tokenMint === USDC_MINT;

  const checks = rateChecks(rate, sandbox);
  let tokenAmount = merchantReceivesUsdc;
  let tokenAmountRaw: string = expectedUsdcRaw.toString();
  let impactPct = 0;
  const feePct = pool?.feePct ?? 0.3;
  let spendUsd = usdTarget;
  let paymentMethod: "direct" | "swap" = "direct";

  if (direct) {
    checks.push(
      check("direct", "No swap needed", "Your USDC goes straight to the merchant's wallet.", "good")
    );
    checks.push(
      check(
        "peg",
        "USDC peg",
        `CoinGecko shows USDC at $${priceUsd.toFixed(4)}.`,
        Math.abs(priceUsd - 1) <= 0.01 ? "good" : "warn"
      )
    );
  } else {
    paymentMethod = "swap";
    if (!pool || pool.reserveUsd <= 0) {
      throw new QuoteError(
        "NO_POOL",
        "We can't find a Solana liquidity pool for this token, so it can't be converted to USDC reliably.",
        422
      );
    }

    if (trustedToken && quoteToken.mint === WSOL_MINT && !pool) {
      throw new QuoteError("NO_POOL", "SOL liquidity is unavailable right now.", 422);
    }

    const spend = requiredSpendUsd(usdTarget, pool.reserveUsd, feePct, SAFETY_BUFFER);
    if (!Number.isFinite(spend)) {
      throw new QuoteError("TOO_LARGE", "This payment is too large for the token's liquidity.", 422);
    }
    spendUsd = spend;
    impactPct = estimateImpactPct(spendUsd, pool.reserveUsd);
    tokenAmount = spendUsd / priceUsd;
    tokenAmountRaw = ceilDivision(
      BigInt(Math.ceil(tokenAmount * 10 ** decimals)) * 101n,
      100n
    ).toString();

    checks.push(
      ...marketChecks({
        quoteToken,
        spendUsd,
        impactPct,
        usdcTarget: merchantReceivesUsdc,
        sandbox,
        marketStale,
      })
    );
    checks.push(...(await authorityChecks(tokenMint)));
    checks.push(
      check(
        "fees",
        "What it costs",
        `${feePct.toFixed(2)}% pool fee + about $0.003 of Solana network fee. Both are already included.`,
        "good"
      )
    );
  }

  if (sandbox) {
    checks.push(check("sandbox", "Test payment", "No funds move. This is a simulated payment.", "good"));
  }

  const verdict = verdictFromChecks(checks);
  const blockers = checks.filter((entry) => entry.status === "bad").map((entry) => entry.detail);

  const sources = [
    {
      label: "Naira rate",
      endpoint: "CoinGecko /simple/price",
      fetchedAt: rate.fetchedAt,
      stale: rate.stale,
    },
    {
      label: "Token price",
      endpoint: "CoinGecko /onchain/simple/networks/solana/token_price",
      fetchedAt: pricesResult.fetchedAt,
      stale: pricesResult.stale,
    },
    ...(pool
      ? [
          {
            label: "Liquidity pool",
            endpoint: "CoinGecko /onchain/networks/solana/tokens/{mint}/pools",
            fetchedAt: poolResult.fetchedAt,
            stale: poolResult.stale,
          },
        ]
      : []),
    ...(info
      ? [
          {
            label: "Token metadata",
            endpoint: "CoinGecko /onchain/networks/solana/tokens/{mint}/info",
            fetchedAt: info.fetchedAt,
            stale: info.stale,
          },
        ]
      : []),
    {
      label: "Mint authority",
      endpoint: "Solana RPC getAccountInfo + getMint",
      fetchedAt: Date.now(),
      stale: false,
    },
  ];

  const quote: Quote = {
    id: `qt_${randomBytes(8).toString("hex")}`,
    invoiceId: invoice.id,
    createdAt: Date.now(),
    expiresAt: Date.now() + QUOTE_TTL_MS,
    verdict,
    checks,
    blockers,
    token: quoteToken,
    paymentMethod,
    ngnAmount: invoice.amountNgn,
    usdAmount: Math.round(usdTarget * 100) / 100,
    merchantReceivesUsdc: Math.round(merchantReceivesUsdc * 1_000_000) / 1_000_000,
    expectedUsdcRaw: expectedUsdcRaw.toString(),
    tokenAmount: formatAmount(tokenAmount, decimals),
    tokenAmountRaw: tokenAmountRaw.toString(),
    tokenAmountUsd: Math.round(spendUsd * 100) / 100,
    impactPct: Math.round(impactPct * 1000) / 1000,
    feePct,
    networkFeeUsd,
    totalCostUsd: Math.round((spendUsd + networkFeeUsd) * 100) / 100,
    rate,
    sandbox,
    dataNotes,
    sources,
  };

  return remember(quote);
}

export type PreparedPayment = {
  kind: "direct" | "swap";
  transaction: string;
  expectedUsdcRaw: string;
  quotedTokenAmount: string;
  maxTokenAmount: string;
  route: string;
  lastValidBlockHeight: number;
  quoteId: string;
};

export async function preparePayment(input: {
  quote: Quote;
  buyer: string;
  merchantWallet: string;
  merchantUsdcAta: string;
}): Promise<PreparedPayment> {
  const quote = input.quote;
  if (quote.paymentMethod === "direct") {
    const { buildUsdcTransfer } = await import("./solana");
    const built = await buildUsdcTransfer({
      payer: input.buyer,
      merchant: input.merchantWallet,
      amountRaw: BigInt(quote.expectedUsdcRaw),
    });
    return {
      kind: "direct",
      transaction: built.transaction,
      expectedUsdcRaw: quote.expectedUsdcRaw,
      quotedTokenAmount: quote.tokenAmount,
      maxTokenAmount: quote.tokenAmount,
      route: "Direct USDC transfer",
      lastValidBlockHeight: built.lastValidBlockHeight,
      quoteId: quote.id,
    };
  }

  const jupiterQuote = await getJupiterQuote({
    inputMint: quote.token.mint,
    outputMint: USDC_MINT,
    amountRaw: BigInt(quote.expectedUsdcRaw),
    swapMode: "ExactOut",
    slippageBps: SWAP_SLIPPAGE_BPS,
  });

  const estimatedRaw = BigInt(quote.tokenAmountRaw);
  const actualIn = BigInt(jupiterQuote.inAmount);
  if (actualIn > (estimatedRaw * 106n) / 100n) {
    throw new QuoteError(
      "PRICE_MOVED",
      "The price moved while you were checking. Please review the refreshed quote.",
      409
    );
  }

  const swap = await buildJupiterSwap({
    quote: jupiterQuote,
    userPublicKey: input.buyer,
    destinationTokenAccount: input.merchantUsdcAta,
  });

  return {
    kind: "swap",
    transaction: swap.transaction,
    expectedUsdcRaw: quote.expectedUsdcRaw,
    quotedTokenAmount: formatAmount(
      rawToNumber(actualIn, quote.token.decimals),
      quote.token.decimals
    ),
    maxTokenAmount: formatAmount(
      rawToNumber(BigInt(jupiterQuote.otherAmountThreshold), quote.token.decimals),
      quote.token.decimals
    ),
    route: routeLabel(jupiterQuote),
    lastValidBlockHeight: swap.lastValidBlockHeight,
    quoteId: quote.id,
  };
}
