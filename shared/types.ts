export type QuoteCheckStatus = "good" | "warn" | "bad" | "unknown";

export type QuoteCheck = {
  id: string;
  label: string;
  detail: string;
  status: QuoteCheckStatus;
};

export type MarketRate = {
  ngnPerUsd: number;
  fetchedAt: number;
  stale: boolean;
  source: "coingecko" | "fallback";
  attribution: string;
};

export type TokenRef = {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  decimals: number;
  priceUsd: number;
  trusted: boolean;
};

export type QuoteToken = TokenRef & {
  poolAddress: string | null;
  poolName: string | null;
  poolAgeHours: number | null;
  reserveUsd: number | null;
  sellers1h: number | null;
  buys1h: number | null;
  priceChangeH24: number | null;
  feePct: number;
  route: string | null;
};

export type Quote = {
  id: string;
  invoiceId: string;
  createdAt: number;
  expiresAt: number;
  verdict: "go" | "caution" | "blocked";
  checks: QuoteCheck[];
  blockers: string[];
  token: QuoteToken;
  paymentMethod: "direct" | "swap";
  ngnAmount: number;
  usdAmount: number;
  merchantReceivesUsdc: number;
  expectedUsdcRaw: string;
  tokenAmount: string;
  tokenAmountRaw: string;
  tokenAmountUsd: number;
  impactPct: number;
  feePct: number;
  networkFeeUsd: number;
  totalCostUsd: number;
  rate: MarketRate;
  sandbox: boolean;
  dataNotes: string[];
  sources: Array<{
    label: string;
    endpoint: string;
    fetchedAt: number;
    stale: boolean;
  }>;
};

export type PortfolioToken = TokenRef & {
  amount: number;
  amountRaw: string;
  usdValue: number;
  ngnValue: number;
  market: "live" | "fixture" | "unknown";
};

export type Portfolio = {
  address: string;
  label: string | null;
  solBalance: number;
  tokens: PortfolioToken[];
  rate: MarketRate;
  fetchedAt: number;
  sandbox: boolean;
};

export type MerchantView = {
  id: string;
  name: string;
  payoutWallet: string;
  createdAt: string;
  demo: boolean;
  stats: {
    payments: number;
    settledUsdc: number;
    collectedNgn: number;
    openInvoices: number;
  };
};

export type InvoiceView = {
  id: string;
  amountNgn: number;
  note: string;
  createdAt: string;
  status: "open" | "paid";
  paidAt?: string;
  sandbox: boolean;
  merchant: { id: string; name: string; demo: boolean };
  payment?: PaymentView | null;
};

export type PaymentView = {
  id: string;
  invoiceId: string;
  signature: string;
  sandbox: boolean;
  sample: boolean;
  tokenMint: string;
  tokenSymbol: string;
  tokenAmount: string;
  usdcAmount: string;
  ngnAmount: number;
  rate: number;
  createdAt: string;
};

export type PrepareResult = {
  kind: "direct" | "swap";
  transaction: string;
  expectedUsdcRaw: string;
  quotedTokenAmount: string;
  maxTokenAmount: string;
  route: string;
  lastValidBlockHeight: number;
  quoteId: string;
};

export type ApiErrorBody = { error: { code: string; message: string } };
