import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ceilDivision,
  estimateImpactPct,
  formatAmount,
  ngnToUsd,
  rawToNumber,
  requiredSpendUsd,
  usdcRawFromUsd,
  verdictFromChecks,
} from "../server/quote-math";
import { MAX_IMPACT_PCT, WARN_IMPACT_PCT } from "../server/config";
import type { QuoteCheck } from "../shared/types";

const check = (status: QuoteCheck["status"]): QuoteCheck =>
  ({ id: "t", label: "t", status, detail: "t" }) as QuoteCheck;

test("ngnToUsd converts at the given rate", () => {
  assert.equal(ngnToUsd(35_000, 1_400), 25);
});

test("ngnToUsd rejects an unusable rate instead of guessing", () => {
  assert.throws(() => ngnToUsd(1000, 0));
  assert.throws(() => ngnToUsd(1000, Number.NaN));
  assert.throws(() => ngnToUsd(Number.NaN, 1400));
});

test("impact grows with trade size and shrinks with depth", () => {
  const small = estimateImpactPct(100, 1_000_000);
  const large = estimateImpactPct(10_000, 1_000_000);
  const deep = estimateImpactPct(10_000, 10_000_000);
  assert.ok(small < large);
  assert.ok(deep < large);
});

test("a pool with no reserve is treated as total impact", () => {
  assert.equal(estimateImpactPct(100, 0), 100);
  assert.equal(estimateImpactPct(0, 1_000_000), 100);
});

test("requiredSpendUsd always exceeds the target (fees + impact + buffer)", () => {
  const spend = requiredSpendUsd(25, 500_000, 0.3);
  assert.ok(spend > 25);
  assert.ok(spend < 26);
});

test("requiredSpendUsd is larger in a thinner pool", () => {
  assert.ok(requiredSpendUsd(500, 20_000, 0.3) > requiredSpendUsd(500, 2_000_000, 0.3));
});

test("an impossible trade can never reach a go verdict", () => {
  // The solver caps impact at 50%, so it can return a finite spend here.
  // The safety net is that the quote re-measures impact on that spend.
  const spend = requiredSpendUsd(10_000, 5_000, 0.3);
  assert.ok(estimateImpactPct(spend, 5_000) > MAX_IMPACT_PCT);
  assert.equal(requiredSpendUsd(10, 0, 0.3), Number.POSITIVE_INFINITY);
});

test("a normal payment in a deep pool stays under the warning threshold", () => {
  const spend = requiredSpendUsd(25, 2_000_000, 0.3);
  assert.ok(estimateImpactPct(spend, 2_000_000) < WARN_IMPACT_PCT);
});

test("requiredSpendUsd of zero is zero", () => {
  assert.equal(requiredSpendUsd(0, 100_000, 0.3), 0);
});

test("usdcRawFromUsd rounds UP so the merchant is never underpaid", () => {
  assert.equal(usdcRawFromUsd(1.0000001), 1_000_001n);
  assert.equal(usdcRawFromUsd(25), 25_000_000n);
});

test("usdcRawFromUsd rejects negative and non-finite amounts", () => {
  assert.throws(() => usdcRawFromUsd(-1));
  assert.throws(() => usdcRawFromUsd(Number.NaN));
});

test("ceilDivision rounds up and rejects a zero divisor", () => {
  assert.equal(ceilDivision(10n, 3n), 4n);
  assert.equal(ceilDivision(9n, 3n), 3n);
  assert.throws(() => ceilDivision(1n, 0n));
});

test("rawToNumber applies decimals", () => {
  assert.equal(rawToNumber(25_000_000n, 6), 25);
  assert.equal(rawToNumber("1500000", 6), 1.5);
});

test("formatAmount avoids scientific notation", () => {
  assert.ok(!/e/i.test(formatAmount(0.0000123)));
  assert.equal(formatAmount(0), "0");
  assert.equal(formatAmount(Number.NaN), "0");
});

// The fail-closed contract: one bad check blocks, any doubt is caution.
test("verdict is blocked if any check is bad", () => {
  assert.equal(verdictFromChecks([check("good"), check("bad"), check("warn")]), "blocked");
});

test("verdict is caution on warn or unknown, never silently go", () => {
  assert.equal(verdictFromChecks([check("good"), check("warn")]), "caution");
  assert.equal(verdictFromChecks([check("good"), check("unknown")]), "caution");
});

test("verdict is go only when every check passes", () => {
  assert.equal(verdictFromChecks([check("good"), check("good")]), "go");
});
