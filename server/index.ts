import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  CG_ATTRIBUTION_URL,
  DEMO_MERCHANT_WALLET,
  IS_PROD,
  PORT,
  publicConfig,
  USDC_MINT,
  USDC_DECIMALS,
  WSOL_MINT,
} from "./config";
import { getRate, getTokenPrices } from "./coingecko";
import { UpstreamError } from "./cache";
import { getSandboxPortfolio, getWalletPortfolio } from "./portfolio";
import { buildQuote, getRememberedQuote, preparePayment, QuoteError } from "./quote";
import {
  createInvoice,
  createMerchant,
  getInvoice,
  getMerchant,
  listInvoices,
  listPayments,
  merchantStats,
  recordPayment,
  resetDemoInvoice,
  syncStore,
  updateMerchant,
  type Invoice,
  type Merchant,
  type Payment,
} from "./store";
import { getUsdcAta, isValidPublicKey, verifyUsdcPayment } from "./solana";
import type {
  InvoiceView,
  MerchantView,
  PaymentView,
  PrepareResult,
} from "../shared/types";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

app.use((_req, res, next) => {
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "strict-origin-when-cross-origin");
  next();
});

app.use("/api", (req, res, next) => {
  res.setHeader("cache-control", "no-store");
  next();
});

app.use("/api", async (_req, _res, next) => {
  await syncStore();
  next();
});

const asString = (value: unknown, max = 200): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const asNumber = (value: unknown): number => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

function fail(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } });
}

function paymentView(payment: Payment): PaymentView {
  return {
    id: payment.id,
    invoiceId: payment.invoiceId,
    signature: payment.signature,
    sandbox: payment.sandbox,
    sample: Boolean(payment.sample),
    tokenMint: payment.tokenMint,
    tokenSymbol: payment.tokenSymbol,
    tokenAmount: payment.tokenAmount,
    usdcAmount: payment.usdcAmount,
    ngnAmount: payment.ngnAmount,
    rate: payment.rate,
    createdAt: payment.createdAt,
  };
}

function merchantView(merchant: Merchant): MerchantView {
  return {
    id: merchant.id,
    name: merchant.name,
    payoutWallet: merchant.payoutWallet,
    createdAt: merchant.createdAt,
    demo: Boolean(merchant.demo),
    stats: merchantStats(merchant.id),
  };
}

function invoiceView(invoice: Invoice, merchant: Merchant): InvoiceView {
  const payment = invoice.paymentId ? listPayments(invoice.merchantId).find((p) => p.id === invoice.paymentId) : null;
  return {
    id: invoice.id,
    amountNgn: invoice.amountNgn,
    note: invoice.note,
    createdAt: invoice.createdAt,
    status: invoice.status,
    ...(invoice.paidAt ? { paidAt: invoice.paidAt } : {}),
    sandbox: Boolean(invoice.sandbox),
    merchant: { id: merchant.id, name: merchant.name, demo: Boolean(merchant.demo) },
    payment: payment ? paymentView(payment) : null,
  };
}

app.get("/api/config", (_req, res) => {
  res.json({
    app: "NairaLink",
    network: "mainnet-beta",
    usdcMint: USDC_MINT,
    usdcDecimals: USDC_DECIMALS,
    demoInvoiceId: "demo",
    demoMerchantId: "demo",
    demoMerchantWallet: DEMO_MERCHANT_WALLET,
    attribution: CG_ATTRIBUTION_URL,
    data: publicConfig(),
    sandbox: true,
  });
});

app.get("/api/health", async (_req, res) => {
  const rate = await getRate();
  res.json({
    ok: true,
    now: new Date().toISOString(),
    rate: {
      ngnPerUsd: rate.ngnPerUsd,
      source: rate.source,
      stale: rate.stale,
      fetchedAt: rate.fetchedAt,
    },
    coingecko: publicConfig().coingecko,
  });
});

app.get("/api/rate", async (_req, res) => {
  res.json(await getRate());
});

const PREVIEW_WIF_MINT = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

/** Small, cache-friendly payload for the landing-page example. */
app.get("/api/preview", async (req, res) => {
  const requested = Number(req.query.ngn);
  const ngn = Number.isFinite(requested)
    ? Math.min(Math.max(Math.round(requested), 100), 10_000_000)
    : 35_000;
  const rate = await getRate();
  const usdAmount = ngn / rate.ngnPerUsd;
  let prices: Record<string, number> = {};
  try {
    prices = (await getTokenPrices([WSOL_MINT, PREVIEW_WIF_MINT])).prices;
  } catch {
    // The landing example can still render with the live naira rate if the
    // onchain price endpoint is rate-limited.
  }
  const solPrice = prices[WSOL_MINT] || 0;
  const wifPrice = prices[PREVIEW_WIF_MINT] || 0;
  res.json({
    rate,
    ngn,
    usd: usdAmount,
    sol: { priceUsd: solPrice, amount: solPrice > 0 ? usdAmount / solPrice : 0 },
    wif: { priceUsd: wifPrice, amount: wifPrice > 0 ? usdAmount / wifPrice : 0 },
  });
});

app.get("/api/sandbox/bootstrap", async (_req, res) => {
  const invoice = getInvoice("demo");
  const merchant = getMerchant("demo");
  if (!invoice || !merchant) return fail(res, 404, "NOT_FOUND", "Sandbox not available.");
  const [portfolio, rate] = await Promise.all([getSandboxPortfolio(), getRate()]);
  res.json({
    invoice: invoiceView(invoice, merchant),
    portfolio,
    rate,
    payoutWallet: merchant.payoutWallet,
  });
});

app.post("/api/sandbox/reset", async (_req, res) => {
  await resetDemoInvoice();
  const invoice = getInvoice("demo");
  const merchant = getMerchant("demo");
  if (!invoice || !merchant) return fail(res, 404, "NOT_FOUND", "Sandbox not available.");
  res.json({ invoice: invoiceView(invoice, merchant) });
});

app.post("/api/merchants", async (req, res) => {
  const name = asString(req.body?.name, 60);
  const payoutWallet = asString(req.body?.payoutWallet, 60);
  if (name.length < 2) return fail(res, 400, "INVALID_NAME", "Enter a business name.");
  if (!isValidPublicKey(payoutWallet)) {
    return fail(res, 400, "INVALID_WALLET", "Enter a valid Solana wallet address for payouts.");
  }
  const merchant = await createMerchant({ name, payoutWallet });
  res.status(201).json(merchantView(merchant));
});

app.get("/api/merchants/:id", (req, res) => {
  const merchant = getMerchant(req.params.id);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  res.json(merchantView(merchant));
});

app.patch("/api/merchants/:id", async (req, res) => {
  const merchant = getMerchant(req.params.id);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  const payoutWallet = asString(req.body?.payoutWallet, 60);
  if (payoutWallet && !isValidPublicKey(payoutWallet)) {
    return fail(res, 400, "INVALID_WALLET", "Enter a valid Solana wallet address.");
  }
  const updated = await updateMerchant(merchant.id, {
    name: asString(req.body?.name, 60) || undefined,
    payoutWallet: payoutWallet || undefined,
  });
  res.json(merchantView(updated!));
});

app.get("/api/merchants/:id/invoices", (req, res) => {
  const merchant = getMerchant(req.params.id);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  res.json(
    listInvoices(merchant.id).map((invoice) => invoiceView(invoice, merchant))
  );
});

app.post("/api/merchants/:id/invoices", async (req, res) => {
  const merchant = getMerchant(req.params.id);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  const amountNgn = asNumber(req.body?.amountNgn);
  if (!Number.isFinite(amountNgn) || amountNgn < 100 || amountNgn > 10_000_000) {
    return fail(res, 400, "INVALID_AMOUNT", "Enter an amount between ₦100 and ₦10,000,000.");
  }
  const note = asString(req.body?.note, 140) || "Payment";
  const invoice = await createInvoice({ merchantId: merchant.id, amountNgn, note });
  res.status(201).json(invoiceView(invoice, merchant));
});

app.get("/api/merchants/:id/payments", (req, res) => {
  const merchant = getMerchant(req.params.id);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  res.json(listPayments(merchant.id).map(paymentView));
});

app.get("/api/invoices/:id", (req, res) => {
  const invoice = getInvoice(req.params.id);
  if (!invoice) return fail(res, 404, "NOT_FOUND", "This checkout link does not exist.");
  const merchant = getMerchant(invoice.merchantId);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");
  res.json(invoiceView(invoice, merchant));
});

app.get("/api/invoices/:id/quote", async (req, res) => {
  const invoice = getInvoice(req.params.id);
  if (!invoice) return fail(res, 404, "NOT_FOUND", "This checkout link does not exist.");
  if (invoice.status === "paid") return fail(res, 409, "ALREADY_PAID", "This invoice is already paid.");
  const tokenMint = asString(req.query.token, 60);
  if (!isValidPublicKey(tokenMint)) return fail(res, 400, "INVALID_TOKEN", "Enter a valid token mint.");

  try {
    const quote = await buildQuote(invoice, tokenMint, { sandbox: Boolean(invoice.sandbox) });
    res.json(quote);
  } catch (error) {
    if (error instanceof QuoteError) return fail(res, error.status, error.code, error.message);
    throw error;
  }
});

app.get("/api/wallet/:owner/portfolio", async (req, res) => {
  const owner = asString(req.params.owner, 60);
  if (!isValidPublicKey(owner)) return fail(res, 400, "INVALID_WALLET", "Enter a valid Solana wallet.");
  try {
    res.json(await getWalletPortfolio(owner));
  } catch (error) {
    return fail(
      res,
      502,
      "RPC_UNAVAILABLE",
      "Could not read this wallet on Solana right now. Try again in a moment."
    );
  }
});

app.post("/api/invoices/:id/prepare", async (req, res) => {
  const invoice = getInvoice(req.params.id);
  if (!invoice) return fail(res, 404, "NOT_FOUND", "This checkout link does not exist.");
  if (invoice.status === "paid") return fail(res, 409, "ALREADY_PAID", "This invoice is already paid.");
  if (invoice.sandbox) {
    return fail(res, 400, "SANDBOX_INVOICE", "Sandbox invoices are settled without a wallet transaction.");
  }
  const quoteId = asString(req.body?.quoteId, 80);
  const wallet = asString(req.body?.wallet, 60);
  if (!isValidPublicKey(wallet)) return fail(res, 400, "INVALID_WALLET", "Connect a valid Solana wallet.");

  const quote = getRememberedQuote(quoteId);
  if (!quote || quote.invoiceId !== invoice.id) {
    return fail(res, 409, "QUOTE_EXPIRED", "That quote is no longer valid. Refresh to get a new one.");
  }
  if (quote.sandbox) return fail(res, 400, "SANDBOX_QUOTE", "Sandbox quotes cannot be prepared.");
  if (quote.expiresAt + 10_000 < Date.now()) {
    return fail(res, 409, "QUOTE_EXPIRED", "That quote expired. Refresh to get a new one.");
  }
  if (quote.verdict === "blocked") {
    return fail(res, 422, "QUOTE_BLOCKED", "This token did not pass the settlement checks.");
  }

  const merchant = getMerchant(invoice.merchantId);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");

  try {
    const prepared = await preparePayment({
      quote,
      buyer: wallet,
      merchantWallet: merchant.payoutWallet,
      merchantUsdcAta: getUsdcAta(merchant.payoutWallet),
    });
    res.json(prepared satisfies PrepareResult);
  } catch (error) {
    if (error instanceof QuoteError) return fail(res, error.status, error.code, error.message);
    return fail(
      res,
      502,
      "SWAP_UNAVAILABLE",
      error instanceof Error
        ? `The swap could not be built: ${error.message.slice(0, 160)}`
        : "The swap could not be built right now."
    );
  }
});

app.post("/api/invoices/:id/confirm", async (req, res) => {
  const invoice = getInvoice(req.params.id);
  if (!invoice) return fail(res, 404, "NOT_FOUND", "This checkout link does not exist.");
  const merchant = getMerchant(invoice.merchantId);
  if (!merchant) return fail(res, 404, "NOT_FOUND", "Merchant not found.");

  const quoteId = asString(req.body?.quoteId, 80);
  const signature = asString(req.body?.signature, 140);
  const quote = getRememberedQuote(quoteId);

  if (!quote || quote.invoiceId !== invoice.id) {
    return fail(res, 409, "QUOTE_EXPIRED", "That quote is no longer valid.");
  }
  if (quote.expiresAt + 5 * 60_000 < Date.now()) {
    return fail(res, 409, "QUOTE_EXPIRED", "That quote expired before the payment was confirmed.");
  }

  if (invoice.status === "paid") {
    const existing = invoice.paymentId
      ? listPayments(merchant.id).find((payment) => payment.id === invoice.paymentId)
      : null;
    if (existing && existing.signature === signature) {
      return res.json({ payment: paymentView(existing), invoice: invoiceView(invoice, merchant) });
    }
    return fail(res, 409, "ALREADY_PAID", "This invoice has already been paid.");
  }

  const paymentInput = {
    invoiceId: invoice.id,
    merchantId: merchant.id,
    signature,
    sandbox: Boolean(invoice.sandbox),
    tokenMint: quote.token.mint,
    tokenSymbol: quote.token.symbol,
    tokenAmount: quote.tokenAmount,
    usdcAmount: (Number(quote.expectedUsdcRaw) / 1_000_000).toFixed(6),
    ngnAmount: invoice.amountNgn,
    rate: quote.rate.ngnPerUsd,
  };

  if (invoice.sandbox) {
    const payment = await recordPayment({
      ...paymentInput,
      signature: signature.startsWith("SANDBOX-") ? signature : `SANDBOX-${randomBytes(6).toString("hex").toUpperCase()}`,
    });
    return res.json({ payment: paymentView(payment), invoice: invoiceView(invoice, merchant) });
  }

  if (!signature || signature.startsWith("SANDBOX-") || !isValidPublicKey(signature)) {
    return fail(res, 400, "INVALID_SIGNATURE", "A valid Solana transaction signature is required.");
  }

  try {
    const verification = await verifyUsdcPayment({
      signature,
      merchant: merchant.payoutWallet,
      minUsdcRaw: BigInt(quote.expectedUsdcRaw),
    });
    if (!verification.ok) {
      return fail(
        res,
        422,
        "PAYMENT_NOT_VERIFIED",
        verification.reason || "We could not verify the USDC payment on Solana."
      );
    }
    const payment = await recordPayment(paymentInput);
    res.json({ payment: paymentView(payment), invoice: invoiceView(invoice, merchant) });
  } catch (error) {
    return fail(
      res,
      502,
      "VERIFICATION_FAILED",
      error instanceof Error ? error.message : "Could not verify the transaction."
    );
  }
});

app.use("/api", (_req, res) => {
  fail(res, 404, "NOT_FOUND", "API route not found.");
});

if (IS_PROD) {
  const dist = path.resolve(process.cwd(), "dist");
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: "1h", index: false }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(dist, "index.html"));
    });
  }
}

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof QuoteError) {
    return fail(res, error.status, error.code, error.message);
  }
  if (error instanceof UpstreamError) {
    return fail(res, 502, "UPSTREAM_ERROR", "A market data provider is unavailable. Try again.");
  }
  console.error("[nairalink]", error);
  return fail(res, 500, "INTERNAL", "Something went wrong on our side.");
});

export default app;

/** Only bind a port when run directly (local dev / long-running hosts). */
const isDirectRun = process.argv[1]?.includes("server/index") ?? false;
if (!process.env.VERCEL && isDirectRun) {
  app.listen(PORT, () => {
    console.log(`NairaLink API on http://localhost:${PORT} · env=${IS_PROD ? "production" : "development"}`);
  });
}
