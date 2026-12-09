import { getRate, getTokenInfo, getTokenPrices } from "./coingecko";
import { FIXTURES, FIXTURE_RATE, SANDBOX_BALANCES } from "./fixtures";
import { getWalletBalances } from "./solana";
import { TRUSTED_TOKENS, USDC_MINT, USDT_MINT, WSOL_MINT } from "./config";
import { formatAmount } from "./quote-math";
import type { MarketRate, Portfolio, PortfolioToken } from "../shared/types";

const DUST_USD = 0.5;

function priceFor(mint: string, prices: Record<string, number>): number | null {
  if (prices[mint] && prices[mint] > 0) return prices[mint];
  if (mint === USDC_MINT || mint === USDT_MINT) return 1;
  const fixture = FIXTURES[mint];
  return fixture ? fixture.priceUsd : null;
}

function tokenMeta(mint: string, info: Awaited<ReturnType<typeof getTokenInfo>>) {
  const trusted = TRUSTED_TOKENS[mint];
  const fixture = FIXTURES[mint];
  return {
    name: info?.name || fixture?.name || trusted?.name || "Unknown token",
    symbol: info?.symbol || fixture?.symbol || trusted?.symbol || mint.slice(0, 4),
    image: info?.image || fixture?.image || null,
    decimals: info?.decimals ?? fixture?.decimals ?? 9,
  };
}

async function enrich(input: {
  address: string;
  label: string | null;
  sol: number;
  balances: Array<{ mint: string; amount: number; amountRaw: string }>;
  sandbox: boolean;
}): Promise<Portfolio> {
  const rateResult = await getRate();
  let rate: MarketRate = {
    ngnPerUsd: rateResult.ngnPerUsd,
    fetchedAt: rateResult.fetchedAt,
    stale: rateResult.stale,
    source: rateResult.source,
    attribution: rateResult.attribution,
  };
  if (input.sandbox && rate.source === "fallback") {
    rate = {
      ...rate,
      ngnPerUsd: FIXTURE_RATE,
      fetchedAt: Date.now(),
      stale: true,
    };
  }

  const mints = [WSOL_MINT, ...input.balances.map((balance) => balance.mint)].filter(
    (mint, index, list) => list.indexOf(mint) === index
  );

  let prices: Record<string, number> = {};
  try {
    prices = (await getTokenPrices(mints)).prices;
  } catch {
    prices = {};
  }

  const entries = input.balances
    .map((balance) => {
      const price = priceFor(balance.mint, prices);
      const market: PortfolioToken["market"] = prices[balance.mint]
        ? "live"
        : input.sandbox && FIXTURES[balance.mint]
          ? "fixture"
          : price
            ? "fixture"
            : "unknown";
      return { ...balance, priceUsd: price, market };
    })
    .filter((entry) => entry.amount > 0)
    .sort((a, b) => b.amount * (b.priceUsd ?? 0) - a.amount * (a.priceUsd ?? 0));

  const top = entries
    .filter((entry) => (entry.priceUsd ?? 0) > 0)
    .slice(0, 8)
    .filter(
      (entry) => entry.amount * (entry.priceUsd ?? 0) > DUST_USD || entry.mint === USDC_MINT
    );

  const infos = await Promise.all(top.map((entry) => getTokenInfo(entry.mint).catch(() => null)));
  const tokens: PortfolioToken[] = top.map((entry, index) => {
    const meta = tokenMeta(entry.mint, infos[index]);
    const price = entry.priceUsd ?? 0;
    return {
      mint: entry.mint,
      name: meta.name,
      symbol: meta.symbol,
      image: meta.image,
      decimals: meta.decimals,
      priceUsd: price,
      trusted: Boolean(TRUSTED_TOKENS[entry.mint]),
      amount: entry.amount,
      amountRaw: entry.amountRaw,
      usdValue: Math.round(entry.amount * price * 100) / 100,
      ngnValue: Math.round(entry.amount * price * rate.ngnPerUsd * 100) / 100,
      market: entry.market,
    };
  });

  return {
    address: input.address,
    label: input.label,
    solBalance: input.sol,
    tokens,
    rate,
    fetchedAt: Date.now(),
    sandbox: input.sandbox,
  };
}

export async function getWalletPortfolio(owner: string): Promise<Portfolio> {
  const balances = await getWalletBalances(owner);
  return enrich({
    address: owner,
    label: `${owner.slice(0, 4)}…${owner.slice(-4)}`,
    sol: balances.sol,
    balances: [
      {
        mint: WSOL_MINT,
        amount: balances.sol,
        amountRaw: BigInt(Math.round(balances.sol * 1e9)).toString(),
      },
      ...balances.tokens.map((token) => ({
        mint: token.mint,
        amount: token.amount,
        amountRaw: token.amountRaw,
      })),
    ],
    sandbox: false,
  });
}

export async function getSandboxPortfolio(): Promise<Portfolio> {
  const balances = Object.entries(SANDBOX_BALANCES).map(([mint, amount]) => {
    const decimals = FIXTURES[mint]?.decimals ?? (mint === WSOL_MINT ? 9 : 6);
    return {
      mint,
      amount,
      amountRaw: BigInt(Math.round(amount * 10 ** decimals)).toString(),
    };
  });
  return enrich({
    address: "sandbox",
    label: "Sandbox wallet",
    sol: SANDBOX_BALANCES[WSOL_MINT] ?? 0,
    balances,
    sandbox: true,
  });
}

export { formatAmount };
