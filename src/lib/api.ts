import type {
  InvoiceView,
  MerchantView,
  PaymentView,
  Portfolio,
  PrepareResult,
  Quote,
  MarketRate,
} from "../../shared/types";

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

type RequestOptions = RequestInit & { signal?: AbortSignal };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(
      "NETWORK",
      "Can't reach the NairaLink server. Run `npm run dev` and try again.",
      0
    );
  }
  const text = await response.text();
  let json: { error?: { code?: string; message?: string } } | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const code = json?.error?.code || "REQUEST_FAILED";
    const message = json?.error?.message || "Something went wrong. Try again.";
    throw new ApiError(code, message, response.status);
  }
  return json as T;
}

export type AppConfig = {
  app: string;
  network: string;
  usdcMint: string;
  usdcDecimals: number;
  demoInvoiceId: string;
  demoMerchantId: string;
  demoMerchantWallet: string;
  attribution: string;
  data: {
    coingecko: { plan: string; keyed: boolean; rest: string; onchain: string; attribution: string };
    solana: { rpcConfigured: boolean; usdcMint: string };
    jupiter: { base: string; keyed: boolean };
  };
  sandbox: boolean;
};

export type Preview = {
  rate: MarketRate;
  ngn: number;
  usd: number;
  sol: { priceUsd: number; amount: number };
  wif: { priceUsd: number; amount: number };
};

export type SandboxBootstrap = {
  invoice: InvoiceView;
  portfolio: Portfolio;
  rate: MarketRate;
  payoutWallet: string;
};

export type ReadyInvoice = {
  invoice: InvoiceView;
  payment: PaymentView;
};

export const api = {
  config: () => request<AppConfig>("/api/config"),
  preview: (ngn = 35000) => request<Preview>(`/api/preview?ngn=${ngn}`),
  rate: () => request<MarketRate>("/api/rate"),
  invoice: (id: string, signal?: AbortSignal) =>
    request<InvoiceView>(`/api/invoices/${encodeURIComponent(id)}`, { signal }),
  quote: (invoiceId: string, tokenMint: string, signal?: AbortSignal) =>
    request<Quote>(
      `/api/invoices/${encodeURIComponent(invoiceId)}/quote?token=${encodeURIComponent(tokenMint)}`,
      { signal }
    ),
  sandboxBootstrap: (signal?: AbortSignal) =>
    request<SandboxBootstrap>("/api/sandbox/bootstrap", { signal }),
  resetSandbox: () => request<{ invoice: InvoiceView }>("/api/sandbox/reset", { method: "POST" }),
  portfolio: (owner: string, signal?: AbortSignal) =>
    request<Portfolio>(`/api/wallet/${encodeURIComponent(owner)}/portfolio`, { signal }),
  prepare: (invoiceId: string, body: { quoteId: string; wallet: string }) =>
    request<PrepareResult>(`/api/invoices/${encodeURIComponent(invoiceId)}/prepare`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  confirm: (
    invoiceId: string,
    body: { quoteId: string; signature: string }
  ) =>
    request<ReadyInvoice>(`/api/invoices/${encodeURIComponent(invoiceId)}/confirm`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  merchant: (id: string) => request<MerchantView>(`/api/merchants/${encodeURIComponent(id)}`),
  createMerchant: (body: { name: string; payoutWallet: string }) =>
    request<MerchantView>("/api/merchants", { method: "POST", body: JSON.stringify(body) }),
  updateMerchant: (id: string, body: { name?: string; payoutWallet?: string }) =>
    request<MerchantView>(`/api/merchants/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  merchantInvoices: (id: string) =>
    request<InvoiceView[]>(`/api/merchants/${encodeURIComponent(id)}/invoices`),
  merchantPayments: (id: string) =>
    request<PaymentView[]>(`/api/merchants/${encodeURIComponent(id)}/payments`),
  createInvoice: (merchantId: string, body: { amountNgn: number; note: string }) =>
    request<InvoiceView>(`/api/merchants/${encodeURIComponent(merchantId)}/invoices`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
