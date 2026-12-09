import { USDC_MINT, USDT_MINT, WSOL_MINT } from "./config";

export const FIXTURE_RATE = 1452.8;

export type TokenFixture = {
  mint: string;
  name: string;
  symbol: string;
  decimals: number;
  priceUsd: number;
  image: string | null;
  reserveUsd: number;
  poolAddress: string;
  poolName: string;
  poolAgeHours: number;
  sellers1h: number;
  buys1h: number;
  priceChangeH24: number;
  feePct: number;
};

export const FIXTURES: Record<string, TokenFixture> = {
  [WSOL_MINT]: {
    mint: WSOL_MINT,
    name: "Solana",
    symbol: "SOL",
    decimals: 9,
    priceUsd: 61.42,
    image: "https://coin-images.coingecko.com/coins/images/4128/large/solana.png",
    reserveUsd: 16_000_000,
    poolAddress: "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2",
    poolName: "SOL / USDC",
    poolAgeHours: 24_000,
    sellers1h: 412,
    buys1h: 506,
    priceChangeH24: 2.1,
    feePct: 0.3,
  },
  [USDC_MINT]: {
    mint: USDC_MINT,
    name: "USD Coin",
    symbol: "USDC",
    decimals: 6,
    priceUsd: 1,
    image: "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png",
    reserveUsd: 20_000_000,
    poolAddress: "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2",
    poolName: "SOL / USDC",
    poolAgeHours: 24_000,
    sellers1h: 412,
    buys1h: 506,
    priceChangeH24: 0.01,
    feePct: 0.3,
  },
  [USDT_MINT]: {
    mint: USDT_MINT,
    name: "Tether",
    symbol: "USDT",
    decimals: 6,
    priceUsd: 0.999,
    image: null,
    reserveUsd: 4_200_000,
    poolAddress: "7XawhbbxtsRcQA8KTkHT9f9nc6d69UwqCDh6U5EEbEmX",
    poolName: "USDT / USDC",
    poolAgeHours: 12_000,
    sellers1h: 91,
    buys1h: 104,
    priceChangeH24: -0.02,
    feePct: 0.3,
  },
  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: {
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    name: "dogwifhat",
    symbol: "WIF",
    decimals: 6,
    priceUsd: 0.127,
    image:
      "https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428",
    reserveUsd: 3_547_000,
    poolAddress: "EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx",
    poolName: "WIF / SOL",
    poolAgeHours: 17_000,
    sellers1h: 17,
    buys1h: 8,
    priceChangeH24: 5.2,
    feePct: 0.3,
  },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    name: "Jupiter",
    symbol: "JUP",
    decimals: 6,
    priceUsd: 0.208,
    image:
      "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1705778058",
    reserveUsd: 2_100_000,
    poolAddress: "5rCf1DM8LjKTw4YqhnoLcngi15FvrRE7svbgzv3wCXv",
    poolName: "JUP / USDC",
    poolAgeHours: 14_000,
    sellers1h: 22,
    buys1h: 31,
    priceChangeH24: -1.4,
    feePct: 0.3,
  },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "BONK",
    decimals: 5,
    priceUsd: 0.0000118,
    image:
      "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
    reserveUsd: 1_240_000,
    poolAddress: "6jV8W2H8n2n4QvXj1C7Jz9iS5MQ8o8m5bS3iQJ8s9o3",
    poolName: "BONK / SOL",
    poolAgeHours: 16_000,
    sellers1h: 38,
    buys1h: 45,
    priceChangeH24: 3.3,
    feePct: 0.3,
  },
};

export const SANDBOX_BALANCES: Record<string, number> = {
  [WSOL_MINT]: 3.42,
  [USDC_MINT]: 64.2,
  [USDT_MINT]: 120,
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm": 850,
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: 240,
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 4_200_000,
};
