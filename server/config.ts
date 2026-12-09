import "dotenv/config";
import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

const env = process.env;

export type CoinGeckoPlan = "public" | "demo" | "pro";

export const PORT = Number(env.PORT || 8787);
export const IS_PROD = env.NODE_ENV === "production";

export const CG_KEY = (env.COINGECKO_API_KEY || "").trim();
export const CG_PLAN: CoinGeckoPlan = (() => {
  const plan = (env.COINGECKO_PLAN || "").toLowerCase();
  if (plan === "public" || plan === "demo" || plan === "pro") return plan;
  return CG_KEY ? "pro" : "public";
})();

export const CG_REST_BASE =
  CG_PLAN === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";

export const CG_ONCHAIN_BASE =
  CG_PLAN === "pro"
    ? "https://pro-api.coingecko.com/api/v3/onchain"
    : "https://api.geckoterminal.com/api/v2";

export const CG_HEADERS: Record<string, string> = CG_KEY
  ? CG_PLAN === "pro"
    ? { "x-cg-pro-api-key": CG_KEY }
    : CG_PLAN === "demo"
      ? { "x-cg-demo-api-key": CG_KEY }
      : {}
  : {};

export const CG_ATTRIBUTION_URL = "https://www.coingecko.com";

export const SOLANA_RPC_URL =
  env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

export const JUPITER_BASE = env.JUPITER_API_URL || "https://lite-api.jup.ag";
export const JUPITER_KEY = (env.JUPITER_API_KEY || "").trim();

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_DECIMALS = 6;

export const TRUSTED_TOKENS: Record<string, { symbol: string; name: string }> = {
  [USDC_MINT]: { symbol: "USDC", name: "USD Coin" },
  [USDT_MINT]: { symbol: "USDT", name: "Tether" },
  [WSOL_MINT]: { symbol: "SOL", name: "Solana" },
};

/** A deliberately unspendable demo payout address (no private key exists). */
export const DEMO_MERCHANT_WALLET = new PublicKey(
  createHash("sha256").update("nairalink-demo-merchant-do-not-send").digest()
).toBase58();

export const FALLBACK_NGN_PER_USD = Number(env.FALLBACK_NGN_PER_USD || 1450);

export const QUOTE_TTL_MS = 90_000;
export const PREPARE_TTL_MS = 100_000;

export const MIN_POOL_RESERVE_USD = Number(env.MIN_POOL_RESERVE_USD || 20_000);
export const WARN_IMPACT_PCT = 1;
export const MAX_IMPACT_PCT = 2.5;
export const SWAP_SLIPPAGE_BPS = 100;
export const SAFETY_BUFFER = 0.004;

export const STORE_PATH =
  env.STORE_PATH || (env.VERCEL ? "/tmp/nairalink-store.json" : "data/store.json");

export function publicConfig() {
  return {
    coingecko: {
      plan: CG_PLAN,
      keyed: Boolean(CG_KEY),
      rest: CG_REST_BASE,
      onchain: CG_ONCHAIN_BASE,
      attribution: CG_ATTRIBUTION_URL,
    },
    solana: { rpcConfigured: Boolean(env.SOLANA_RPC_URL), usdcMint: USDC_MINT },
    jupiter: { base: JUPITER_BASE, keyed: Boolean(JUPITER_KEY) },
  };
}
