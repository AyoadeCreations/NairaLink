import {
  CG_ATTRIBUTION_URL,
  CG_HEADERS,
  CG_ONCHAIN_BASE,
  CG_REST_BASE,
  FALLBACK_NGN_PER_USD,
  USDC_MINT,
  USDT_MINT,
  WSOL_MINT,
} from "./config";
import { Cached, cached, fetchJson, readCache } from "./cache";

export type Rate = {
  ngnPerUsd: number;
  usd: number;
  fetchedAt: number;
  ageMs: number;
  stale: boolean;
  source: "coingecko" | "fallback";
  attribution: string;
};

export type TokenInfo = {
  mint: string;
  name: string;
  symbol: string;
  decimals: number | null;
  image: string | null;
  coingeckoId: string | null;
  fetchedAt: number;
  stale: boolean;
};

export type Pool = {
  address: string;
  name: string;
  dex: string | null;
  baseMint: string | null;
  quoteMint: string | null;
  basePriceUsd: number | null;
  quotePriceUsd: number | null;
  reserveUsd: number;
  createdAt: string | null;
  ageHours: number | null;
  feePct: number | null;
  h24: { buys: number; sells: number; buyers: number; sellers: number };
  h1: { buys: number; sells: number; buyers: number; sellers: number };
  priceChangeH24: number | null;
  volumeH24Usd: number;
  fetchedAt: number;
  stale: boolean;
};

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

/** NGN per USD from CoinGecko. Uses USDC and USDT and takes the midpoint. */
export async function getRate(): Promise<Rate> {
  try {
    const result = await cached("cg:rate:ngn", 60_000, async () => {
      const url = `${CG_REST_BASE}/simple/price?ids=usd-coin,tether&vs_currencies=ngn,usd`;
      const json = await fetchJson<Record<string, { ngn?: number; usd?: number }>>(url, {
        headers: CG_HEADERS,
      });
      const values = [json["usd-coin"]?.ngn, json.tether?.ngn].filter(
        (value): value is number => typeof value === "number" && value > 100
      );
      if (values.length === 0) throw new Error("CoinGecko returned no NGN rate");
      const ngn = values.reduce((a, b) => a + b, 0) / values.length;
      return { ngnPerUsd: Math.round(ngn * 100) / 100 };
    });

    return {
      ngnPerUsd: result.value.ngnPerUsd,
      usd: 1 / result.value.ngnPerUsd,
      fetchedAt: result.fetchedAt,
      ageMs: result.ageMs,
      stale: result.stale,
      source: "coingecko",
      attribution: CG_ATTRIBUTION_URL,
    };
  } catch {
    return {
      ngnPerUsd: FALLBACK_NGN_PER_USD,
      usd: 1 / FALLBACK_NGN_PER_USD,
      fetchedAt: 0,
      ageMs: Number.POSITIVE_INFINITY,
      stale: true,
      source: "fallback",
      attribution: CG_ATTRIBUTION_URL,
    };
  }
}

/** The most recent rate CoinGecko actually returned this process, if any. */
export async function getLastGoodRate(): Promise<{ ngnPerUsd: number; fetchedAt: number } | null> {
  const entry = readCache<{ ngnPerUsd: number }>("cg:rate:ngn");
  if (!entry) return null;
  return { ngnPerUsd: entry.value.ngnPerUsd, fetchedAt: entry.fetchedAt };
}

type OnchainPriceResponse = {
  data?: {
    attributes?: {
      token_prices?: Record<string, string | number>;
    };
  };
};

/** USD prices for one or more SPL mints from CoinGecko onchain data. */
export async function getTokenPrices(
  mints: string[]
): Promise<{ prices: Record<string, number>; fetchedAt: number; stale: boolean }> {
  const unique = [...new Set(mints.map((mint) => mint.trim()).filter(Boolean))].sort();
  if (unique.length === 0) {
    return { prices: {}, fetchedAt: Date.now(), stale: false };
  }

  const key = `cg:prices:${unique.join(",")}`;
  const result = await cached(key, 45_000, async () => {
    const url = `${CG_ONCHAIN_BASE}/simple/networks/solana/token_price/${unique
      .map(encodeURIComponent)
      .join(",")}`;
    const json = await fetchJson<OnchainPriceResponse>(url, { headers: CG_HEADERS });
    const raw = json.data?.attributes?.token_prices ?? {};
    const prices: Record<string, number> = {};
    for (const [mint, value] of Object.entries(raw)) {
      const price = num(value);
      if (price !== null && price > 0) prices[mint] = price;
    }
    if (Object.keys(prices).length === 0) throw new Error("No token prices returned");
    return prices;
  });

  return { prices: result.value, fetchedAt: result.fetchedAt, stale: result.stale };
}

type TokenInfoResponse = {
  data?: {
    attributes?: Record<string, unknown>;
  };
};

const infoFromAttributes = (mint: string, attributes: Record<string, unknown>): TokenInfo => {
  const image =
    str(attributes.image_url) ||
    (typeof attributes.image === "object" && attributes.image
      ? str((attributes.image as Record<string, unknown>).large) ||
        str((attributes.image as Record<string, unknown>).small)
      : null);
  return {
    mint,
    name: str(attributes.name) || "Unknown token",
    symbol: (str(attributes.symbol) || mint.slice(0, 4)).toUpperCase(),
    decimals: num(attributes.decimals),
    image,
    coingeckoId: str(attributes.coingecko_coin_id),
    fetchedAt: Date.now(),
    stale: false,
  };
};

/** Token metadata from CoinGecko onchain token info, with a token-detail fallback. */
export async function getTokenInfo(mint: string): Promise<TokenInfo | null> {
  if (mint === WSOL_MINT) {
    return {
      mint,
      name: "Solana",
      symbol: "SOL",
      decimals: 9,
      image:
        "https://coin-images.coingecko.com/coins/images/4128/large/solana.png",
      coingeckoId: "solana",
      fetchedAt: Date.now(),
      stale: false,
    };
  }
  if (mint === USDC_MINT) {
    return {
      mint,
      name: "USD Coin",
      symbol: "USDC",
      decimals: 6,
      image:
        "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png",
      coingeckoId: "usd-coin",
      fetchedAt: Date.now(),
      stale: false,
    };
  }

  try {
    const result = await cached(`cg:info:${mint}`, 30 * 60_000, async () => {
      const encoded = encodeURIComponent(mint);
      try {
        const info = await fetchJson<TokenInfoResponse>(
          `${CG_ONCHAIN_BASE}/networks/solana/tokens/${encoded}/info`,
          { headers: CG_HEADERS }
        );
        const attributes = info.data?.attributes;
        if (attributes) return infoFromAttributes(mint, attributes);
      } catch {
        // Public GeckoTerminal does not expose /info for every token; fall through.
      }
      const token = await fetchJson<TokenInfoResponse>(
        `${CG_ONCHAIN_BASE}/networks/solana/tokens/${encoded}`,
        { headers: CG_HEADERS }
      );
      const attributes = token.data?.attributes;
      if (!attributes) throw new Error("Token not indexed by CoinGecko");
      return infoFromAttributes(mint, attributes);
    });
    return { ...result.value, fetchedAt: result.fetchedAt, stale: result.stale };
  } catch {
    return null;
  }
}

const toPool = (item: unknown, mint: string): Pool | null => {
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  const attributes = (record.attributes || {}) as Record<string, unknown>;
  const relationships = (record.relationships || {}) as Record<string, unknown>;
  const relId = (key: string): string | null => {
    const relation = relationships[key] as { data?: { id?: string } } | undefined;
    const id = relation?.data?.id;
    return typeof id === "string" ? id.replace(/^solana_/, "") : null;
  };

  const address = str(attributes.address);
  if (!address) return null;
  const reserveUsd = num(attributes.reserve_in_usd) ?? 0;
  const createdAt = str(attributes.pool_created_at);
  const createdMs = createdAt ? Date.parse(createdAt) : NaN;
  const transactions = (attributes.transactions || {}) as Record<string, Record<string, number>>;
  const cleanStats = (value: Record<string, number> | undefined) => ({
    buys: Number(value?.buys || 0),
    sells: Number(value?.sells || 0),
    buyers: Number(value?.buyers || 0),
    sellers: Number(value?.sellers || 0),
  });
  const fee =
    num(attributes.pool_fee_percentage) ??
    num(attributes.fee_percentage) ??
    null;

  const dexRelation = relationships.dex as { data?: { id?: string } } | undefined;
  return {
    address,
    name: str(attributes.name) || "Liquidity pool",
    dex: str(attributes.dex_id) || dexRelation?.data?.id || null,
    baseMint: relId("base_token") || mint,
    quoteMint: relId("quote_token"),
    basePriceUsd: num(attributes.base_token_price_usd),
    quotePriceUsd: num(attributes.quote_token_price_usd),
    reserveUsd,
    createdAt,
    ageHours: Number.isFinite(createdMs) ? (Date.now() - createdMs) / 3_600_000 : null,
    feePct: fee,
    h24: cleanStats(transactions.h24),
    h1: cleanStats(transactions.h1),
    priceChangeH24:
      num((attributes.price_change_percentage as Record<string, unknown> | undefined)?.h24),
    volumeH24Usd: num((attributes.volume_usd as Record<string, unknown> | undefined)?.h24) ?? 0,
    fetchedAt: Date.now(),
    stale: false,
  };
};

/** Deepest pools for a token, as reported by CoinGecko onchain data. */
export async function getTokenPools(mint: string): Promise<{
  pools: Pool[];
  fetchedAt: number;
  stale: boolean;
}> {
  const result = await cached(`cg:pools:${mint}`, 120_000, async () => {
    const url = `${CG_ONCHAIN_BASE}/networks/solana/tokens/${encodeURIComponent(
      mint
    )}/pools?page=1`;
    const json = await fetchJson<{ data?: unknown[] }>(url, { headers: CG_HEADERS });
    const parsed = (json.data || [])
      .map((item) => toPool(item, mint))
      .filter((pool): pool is Pool => Boolean(pool))
      .filter((pool) => pool.reserveUsd > 0);

    // A token can appear in a pool as the base or the quote. Pools where it is
    // the base token give the cleanest sell-side depth. Prefer a USD/SOL quote
    // when one exists, because that is the route a checkout will settle through.
    const trustedQuote = new Set([USDC_MINT, USDT_MINT, WSOL_MINT]);
    const basePools = parsed.filter((pool) => pool.baseMint === mint);
    const quotePools = parsed.filter((pool) => pool.quoteMint === mint);
    const preferred = basePools.filter(
      (pool) => pool.quoteMint && trustedQuote.has(pool.quoteMint)
    );
    const isQuoteTradePair = (pool: Pool) =>
      Boolean(pool.quoteMint) && Boolean(pool.baseMint) && trustedQuote.has(pool.baseMint as string);
    // A token with millions of tiny pools (SOL is paired with hundreds of launch
    // tokens) should be judged by its real trading pairs, not by whichever random
    // pair happens to hold the most TVL.
    const baseQuotePools = basePools.filter(isQuoteTradePair);
    const quoteQuotePools = quotePools.filter(isQuoteTradePair);
    const tiers = [
      preferred,
      [...baseQuotePools, ...quoteQuotePools],
      baseQuotePools.length + quoteQuotePools.length > 0 ? [] : basePools,
      quotePools,
    ];
    const pools = (tiers.find((tier) => tier.length > 0) ?? []).sort(
      (a, b) => b.reserveUsd - a.reserveUsd
    );
    return pools;
  });

  return { pools: result.value, fetchedAt: result.fetchedAt, stale: result.stale };
}

export async function getBestPool(mint: string): Promise<{
  pool: Pool | null;
  pools: Pool[];
  fetchedAt: number;
  stale: boolean;
}> {
  const result = await getTokenPools(mint);
  return {
    pool: result.pools[0] ?? null,
    pools: result.pools.slice(0, 4),
    fetchedAt: result.fetchedAt,
    stale: result.stale,
  };
}

export type { Cached };
