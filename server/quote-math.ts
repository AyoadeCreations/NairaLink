import type { QuoteCheck } from "../shared/types";

export function ngnToUsd(ngn: number, ngnPerUsd: number): number {
  if (!Number.isFinite(ngn) || !Number.isFinite(ngnPerUsd) || ngnPerUsd <= 0) {
    throw new Error("Invalid naira conversion");
  }
  return ngn / ngnPerUsd;
}

/** Constant-product-ish price impact as a percent. Used before any swap is built. */
export function estimateImpactPct(spendUsd: number, reserveUsd: number): number {
  if (reserveUsd <= 0 || spendUsd <= 0) return 100;
  const quoteReserve = reserveUsd / 2;
  return (spendUsd / (quoteReserve + spendUsd)) * 100;
}

/**
 * How much a seller must sell (in USD) so the merchant nets `targetUsd` after
 * pool fees, price impact and a safety buffer. Iterated because impact depends
 * on the size of the trade itself.
 */
export function requiredSpendUsd(
  targetUsd: number,
  reserveUsd: number,
  feePct: number,
  bufferFraction = 0.004
): number {
  if (targetUsd <= 0) return 0;
  if (reserveUsd <= 0) return Number.POSITIVE_INFINITY;
  const fee = Math.min(Math.max(feePct / 100, 0), 0.1);
  let spend = targetUsd * (1 + fee + bufferFraction);
  for (let i = 0; i < 5; i++) {
    const impact = Math.min(estimateImpactPct(spend, reserveUsd) / 100, 0.5);
    const netRatio = 1 - fee - impact - bufferFraction;
    if (netRatio <= 0.2) return Number.POSITIVE_INFINITY;
    spend = targetUsd / netRatio;
  }
  return spend;
}

export function usdcRawFromUsd(usd: number, decimals = 6): bigint {
  if (!Number.isFinite(usd) || usd < 0) throw new Error("Invalid USD amount");
  return BigInt(Math.ceil(usd * 10 ** decimals));
}

export function rawToNumber(raw: bigint | string, decimals: number): number {
  return Number(BigInt(raw)) / 10 ** decimals;
}

export function ceilDivision(value: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) throw new Error("Invalid divisor");
  return (value + divisor - 1n) / divisor;
}

/** Display a token amount without scientific notation and without fake precision. */
export function formatAmount(value: number, maxDecimals = 6): string {
  if (!Number.isFinite(value)) return "0";
  if (value === 0) return "0";
  if (value >= 1_000_000) {
    return value.toLocaleString("en-NG", { maximumFractionDigits: 0 });
  }
  if (value >= 1) {
    return value.toLocaleString("en-NG", {
      minimumFractionDigits: 0,
      maximumFractionDigits: Math.min(4, maxDecimals),
    });
  }
  if (value >= 0.001) {
    return value.toLocaleString("en-NG", { maximumFractionDigits: maxDecimals });
  }
  return value.toPrecision(3);
}

export function verdictFromChecks(checks: QuoteCheck[]): "go" | "caution" | "blocked" {
  if (checks.some((check) => check.status === "bad")) return "blocked";
  if (checks.some((check) => check.status === "warn" || check.status === "unknown")) return "caution";
  return "go";
}
