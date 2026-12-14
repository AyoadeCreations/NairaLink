import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { DEMO_MERCHANT_WALLET, STORE_PATH } from "./config";

export type Merchant = {
  id: string;
  name: string;
  payoutWallet: string;
  createdAt: string;
  demo?: boolean;
};

export type Invoice = {
  id: string;
  merchantId: string;
  amountNgn: number;
  note: string;
  createdAt: string;
  status: "open" | "paid";
  paidAt?: string;
  paymentId?: string;
  sandbox?: boolean;
  sample?: boolean;
};

export type Payment = {
  id: string;
  invoiceId: string;
  merchantId: string;
  signature: string;
  sandbox: boolean;
  sample?: boolean;
  tokenMint: string;
  tokenSymbol: string;
  tokenAmount: string;
  usdcAmount: string;
  ngnAmount: number;
  rate: number;
  createdAt: string;
};

type StoreData = {
  merchants: Merchant[];
  invoices: Invoice[];
  payments: Payment[];
};

let data: StoreData = { merchants: [], invoices: [], payments: [] };
let writeChain: Promise<void> = Promise.resolve();

const id = (prefix: string, bytes = 6) => `${prefix}_${randomBytes(bytes).toString("hex")}`;
const now = () => new Date().toISOString();
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function seed(): StoreData {
  const merchant: Merchant = {
    id: "demo",
    name: "Amara's Kitchen",
    payoutWallet: DEMO_MERCHANT_WALLET,
    createdAt: daysAgo(30),
    demo: true,
  };

  const invoices: Invoice[] = [
    {
      id: "demo",
      merchantId: "demo",
      amountNgn: 35_000,
      note: "Catering deposit · 30 guests",
      createdAt: now(),
      status: "open",
      sandbox: true,
    },
    {
      id: "sample_weekend",
      merchantId: "demo",
      amountNgn: 42_500,
      note: "Weekend pre-order · jollof + peppered chicken",
      createdAt: daysAgo(2),
      status: "paid",
      paidAt: daysAgo(2),
      paymentId: "pay_sample_1",
      sample: true,
    },
    {
      id: "sample_lunch",
      merchantId: "demo",
      amountNgn: 75_000,
      note: "Lunch packs x20 · office order",
      createdAt: daysAgo(5),
      status: "paid",
      paidAt: daysAgo(5),
      paymentId: "pay_sample_2",
      sample: true,
    },
    {
      id: "sample_event",
      merchantId: "demo",
      amountNgn: 320_000,
      note: "Event catering · 80 guests",
      createdAt: daysAgo(9),
      status: "paid",
      paidAt: daysAgo(9),
      paymentId: "pay_sample_3",
      sample: true,
    },
  ];

  const payments: Payment[] = [
    {
      id: "pay_sample_1",
      invoiceId: "sample_weekend",
      merchantId: "demo",
      signature: "5SampleWeekendSignatureNairalink111111111111111111111",
      sandbox: false,
      sample: true,
      tokenMint: "So11111111111111111111111111111111111111112",
      tokenSymbol: "SOL",
      tokenAmount: "0.52",
      usdcAmount: "31.42",
      ngnAmount: 42_500,
      rate: 1352.75,
      createdAt: daysAgo(2),
    },
    {
      id: "pay_sample_2",
      invoiceId: "sample_lunch",
      merchantId: "demo",
      signature: "5SampleLunchSignatureNairalink2222222222222222222222",
      sandbox: false,
      sample: true,
      tokenMint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
      tokenSymbol: "WIF",
      tokenAmount: "428.1",
      usdcAmount: "55.31",
      ngnAmount: 75_000,
      rate: 1356.1,
      createdAt: daysAgo(5),
    },
    {
      id: "pay_sample_3",
      invoiceId: "sample_event",
      merchantId: "demo",
      signature: "5SampleEventSignatureNairalink33333333333333333333",
      sandbox: false,
      sample: true,
      tokenMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      tokenSymbol: "USDC",
      tokenAmount: "237.05",
      usdcAmount: "237.05",
      ngnAmount: 320_000,
      rate: 1349.92,
      createdAt: daysAgo(9),
    },
  ];

  return { merchants: [merchant], invoices, payments };
}

/* Upstash / Vercel KV over the REST API, so a serverless deploy keeps its data.
   Without it we fall back to a local JSON file (dev) or /tmp (ephemeral). */
const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim();
const KV_TOKEN = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
const KV_KEY = "nairalink:store";
const useKv = Boolean(KV_URL && KV_TOKEN);

async function readRaw(): Promise<string> {
  if (!useKv) return fs.readFile(STORE_PATH, "utf8");
  const res = await fetch(`${KV_URL}/get/${KV_KEY}`, {
    headers: { authorization: `Bearer ${KV_TOKEN}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`KV read failed (${res.status})`);
  const body = (await res.json()) as { result?: string | null };
  if (!body.result) throw new Error("KV empty");
  return body.result;
}

async function writeRaw(text: string): Promise<void> {
  if (useKv) {
    const res = await fetch(`${KV_URL}/set/${KV_KEY}`, {
      method: "POST",
      headers: { authorization: `Bearer ${KV_TOKEN}` },
      body: text,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`KV write failed (${res.status})`);
    return;
  }
  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
  const temp = `${STORE_PATH}.tmp`;
  await fs.writeFile(temp, text);
  await fs.rename(temp, STORE_PATH);
}

function adopt(raw: string) {
  const parsed = JSON.parse(raw) as StoreData;
  if (!Array.isArray(parsed.merchants) || !Array.isArray(parsed.invoices)) {
    throw new Error("Malformed store");
  }
  data = {
    merchants: parsed.merchants,
    invoices: parsed.invoices,
    payments: parsed.payments || [],
  };
  if (!data.merchants.some((merchant) => merchant.id === "demo")) {
    data.merchants.push(seed().merchants[0]);
  }
  if (!data.invoices.some((invoice) => invoice.id === "demo")) {
    data.invoices.push(seed().invoices[0]);
  }
}

async function load() {
  try {
    adopt(await readRaw());
  } catch {
    data = seed();
    await persist();
  }
}

/* Serverless runs many instances, each with its own memory. With a shared KV
   store, re-read it at the start of every API request so a merchant created on
   one instance is visible on all of them. A failed read keeps the last copy. */
export async function syncStore(): Promise<void> {
  if (!useKv) return;
  try {
    adopt(await readRaw());
  } catch {
    /* KV empty or unreachable: keep serving the in-memory copy. */
  }
}

async function persist() {
  const run = async () => {
    await writeRaw(JSON.stringify(data, null, 2));
  };
  writeChain = writeChain.then(run, run);
  await writeChain;
}

await load();

export async function createMerchant(input: {
  name: string;
  payoutWallet: string;
}): Promise<Merchant> {
  const merchant: Merchant = {
    id: id("mch", 5),
    name: input.name.trim(),
    payoutWallet: input.payoutWallet.trim(),
    createdAt: now(),
  };
  data.merchants.push(merchant);
  await persist();
  return merchant;
}

export function getMerchant(merchantId: string): Merchant | null {
  return data.merchants.find((merchant) => merchant.id === merchantId) ?? null;
}

export async function updateMerchant(
  merchantId: string,
  patch: { name?: string; payoutWallet?: string }
): Promise<Merchant | null> {
  const merchant = getMerchant(merchantId);
  if (!merchant) return null;
  if (patch.name?.trim()) merchant.name = patch.name.trim().slice(0, 80);
  if (patch.payoutWallet?.trim()) merchant.payoutWallet = patch.payoutWallet.trim();
  await persist();
  return merchant;
}

export async function createInvoice(input: {
  merchantId: string;
  amountNgn: number;
  note: string;
}): Promise<Invoice> {
  const invoice: Invoice = {
    id: id("inv", 7),
    merchantId: input.merchantId,
    amountNgn: Math.round(input.amountNgn * 100) / 100,
    note: input.note.trim().slice(0, 140),
    createdAt: now(),
    status: "open",
  };
  data.invoices.push(invoice);
  await persist();
  return invoice;
}

export function getInvoice(invoiceId: string): Invoice | null {
  return data.invoices.find((invoice) => invoice.id === invoiceId) ?? null;
}

export function listInvoices(merchantId: string): Invoice[] {
  return data.invoices
    .filter((invoice) => invoice.merchantId === merchantId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listPayments(merchantId: string): Payment[] {
  return data.payments
    .filter((payment) => payment.merchantId === merchantId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getPayment(paymentId: string): Payment | null {
  return data.payments.find((payment) => payment.id === paymentId) ?? null;
}

export async function recordPayment(input: Omit<Payment, "id" | "createdAt">): Promise<Payment> {
  const existing = data.payments.find(
    (payment) => payment.invoiceId === input.invoiceId && payment.signature === input.signature
  );
  if (existing) return existing;

  const payment: Payment = { ...input, id: id("pay", 6), createdAt: now() };
  data.payments.push(payment);
  const invoice = getInvoice(input.invoiceId);
  if (invoice) {
    invoice.status = "paid";
    invoice.paidAt = payment.createdAt;
    invoice.paymentId = payment.id;
  }
  await persist();
  return payment;
}

export async function resetDemoInvoice(): Promise<void> {
  const invoice = getInvoice("demo");
  if (invoice) {
    invoice.status = "open";
    delete invoice.paidAt;
    delete invoice.paymentId;
  }
  data.payments = data.payments.filter((payment) => payment.invoiceId !== "demo");
  await persist();
}

export function merchantStats(merchantId: string) {
  const payments = listPayments(merchantId);
  const settledUsdc = payments.reduce((total, payment) => total + Number(payment.usdcAmount), 0);
  const collectedNgn = payments.reduce((total, payment) => total + Number(payment.ngnAmount), 0);
  return {
    payments: payments.length,
    settledUsdc: Math.round(settledUsdc * 100) / 100,
    collectedNgn: Math.round(collectedNgn * 100) / 100,
    openInvoices: listInvoices(merchantId).filter((invoice) => invoice.status === "open").length,
  };
}
