import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  FlaskConical,
  Link2,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Store,
  Wallet,
} from "lucide-react";
import type { InvoiceView, MerchantView } from "../../shared/types";
import { api, ApiError, type AppConfig } from "../lib/api";
import { dateShort, naira, shortAddress, usd } from "../lib/format";
import { MerchantSetup } from "../components/MerchantSetup";
import { ShareInvoiceSheet } from "../components/ShareInvoiceSheet";

const STORAGE_KEY = "nairalink.merchant.v1";
const DEMO_WALLET_FALLBACK = "9JyunqWs387VZU7FyhiQ5VcdgjPi9sXSuYJb9VC9oEdb";

type Filter = "all" | "open" | "paid";

function parseAmount(value: string): number {
  return Number(value.replace(/[^0-9.]/g, ""));
}

function invoiceUrl(invoice: InvoiceView): string {
  return window.location.origin + "/pay/" + invoice.id;
}

export default function DashboardPage() {
  const [merchantId, setMerchantId] = useState<string | null>(() => {
    const wantsDemo = new URLSearchParams(window.location.search).get("demo") === "1";
    if (wantsDemo) {
      localStorage.setItem(STORAGE_KEY, "demo");
      return "demo";
    }
    return localStorage.getItem(STORAGE_KEY);
  });
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [merchant, setMerchant] = useState<MerchantView | null>(null);
  const [invoices, setInvoices] = useState<InvoiceView[]>([]);
  const [rate, setRate] = useState(1354.47);
  const [loading, setLoading] = useState(Boolean(merchantId));
  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [share, setShare] = useState<InvoiceView | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [payoutCopied, setPayoutCopied] = useState(false);
  const [editingPayout, setEditingPayout] = useState(false);
  const [payoutDraft, setPayoutDraft] = useState("");
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    api
      .config()
      .then((next) => {
        if (live) setConfig(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!merchantId) {
      setMerchant(null);
      setInvoices([]);
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    setPageError(null);
    Promise.all([api.merchant(merchantId), api.merchantInvoices(merchantId), api.rate()])
      .then(([nextMerchant, nextInvoices, nextRate]) => {
        if (!live) return;
        setMerchant(nextMerchant);
        setInvoices(nextInvoices);
        setRate(nextRate.ngnPerUsd);
        setPayoutDraft(nextMerchant.payoutWallet);
      })
      .catch((caught) => {
        if (!live) return;
        if (caught instanceof ApiError && caught.status === 404) {
          localStorage.removeItem(STORAGE_KEY);
          setMerchantId(null);
          setMerchant(null);
        } else {
          setPageError(caught instanceof ApiError ? caught.message : "Could not load this store.");
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [merchantId, refreshTick]);

  const filtered = useMemo(() => {
    if (filter === "all") return invoices;
    return invoices.filter((invoice) => invoice.status === filter);
  }, [filter, invoices]);

  const openInvoices = invoices.filter((invoice) => invoice.status === "open");
  const parsed = parseAmount(amount);
  const amountValid = Number.isFinite(parsed) && parsed >= 100 && parsed <= 10_000_000;
  const demoWallet = config?.demoMerchantWallet || DEMO_WALLET_FALLBACK;

  function openDemo() {
    localStorage.setItem(STORAGE_KEY, "demo");
    setMerchantId("demo");
  }

  function openOwnStore() {
    localStorage.removeItem(STORAGE_KEY);
    setMerchantId(null);
    setMerchant(null);
    setInvoices([]);
    setPageError(null);
  }

  function handleCreated(next: MerchantView) {
    localStorage.setItem(STORAGE_KEY, next.id);
    setMerchant(next);
    setMerchantId(next.id);
  }

  async function createInvoice(event: FormEvent) {
    event.preventDefault();
    if (!merchant || creating) return;
    setFormError(null);
    if (!Number.isFinite(parsed) || parsed < 100 || parsed > 10_000_000) {
      setFormError("Enter an amount between ₦100 and ₦10,000,000.");
      return;
    }
    setCreating(true);
    try {
      const invoice = await api.createInvoice(merchant.id, {
        amountNgn: parsed,
        note: note.trim() || "Payment",
      });
      setInvoices((current) => [invoice, ...current]);
      setShare(invoice);
      setAmount("");
      setNote("");
      api
        .merchant(merchant.id)
        .then((refreshed) => setMerchant(refreshed))
        .catch(() => undefined);
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : "Could not create this link.");
    } finally {
      setCreating(false);
    }
  }

  async function copyInvoiceLink(invoice: InvoiceView) {
    try {
      await navigator.clipboard.writeText(invoiceUrl(invoice));
      setCopiedId(invoice.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }

  async function copyPayout() {
    if (!merchant) return;
    try {
      await navigator.clipboard.writeText(merchant.payoutWallet);
      setPayoutCopied(true);
      window.setTimeout(() => setPayoutCopied(false), 1800);
    } catch {
      setPayoutCopied(false);
    }
  }

  async function savePayout(event: FormEvent) {
    event.preventDefault();
    if (!merchant || savingPayout) return;
    setPayoutError(null);
    if (payoutDraft.trim().length < 32) {
      setPayoutError("Enter a valid Solana wallet address.");
      return;
    }
    setSavingPayout(true);
    try {
      const next = await api.updateMerchant(merchant.id, { payoutWallet: payoutDraft.trim() });
      setMerchant(next);
      setEditingPayout(false);
    } catch (caught) {
      setPayoutError(caught instanceof ApiError ? caught.message : "Could not update the payout wallet.");
    } finally {
      setSavingPayout(false);
    }
  }

  if (!merchantId) {
    return <MerchantSetup demoWallet={demoWallet} onCreated={handleCreated} onDemo={openDemo} />;
  }

  if (loading && !merchant) {
    return (
      <main className="page">
        <div className="skeleton" style={{ width: 220, height: 18, marginTop: 30 }} />
        <div className="skeleton" style={{ width: 360, height: 52, marginTop: 14 }} />
        <div className="stat-grid" style={{ marginTop: 24 }}>
          <div className="skeleton" style={{ height: 112 }} />
          <div className="skeleton" style={{ height: 112 }} />
          <div className="skeleton" style={{ height: 112 }} />
        </div>
        <div className="skeleton" style={{ height: 320, marginTop: 18 }} />
      </main>
    );
  }

  if (!merchant) {
    return (
      <main className="page page-narrow">
        <div style={{ paddingTop: 50 }}>
          <h1 className="title" style={{ fontSize: 46 }}>Store unavailable.</h1>
          <p className="lede">{pageError || "Could not load this store."}</p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button className="btn btn-primary" type="button" onClick={() => setRefreshTick((value) => value + 1)}>
              Try again
            </button>
            <button className="btn btn-ghost" type="button" onClick={openOwnStore}>
              Start a new store
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <div className="dash-head">
        <div>
          <span className="eyebrow">
            <span className="eyebrow-dot" /> {merchant.demo ? "Demo store" : "Merchant dashboard"}
          </span>
          <h1 className="dash-title">{merchant.name}</h1>
          <div className="dash-sub">
            <span className="mono">{shortAddress(merchant.payoutWallet, 5)}</span>
            <span className="dot-sep" />
            <span>Settles in USDC on Solana</span>
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-ghost btn-sm" onClick={openOwnStore} type="button">
            <Plus size={14} /> New store
          </button>
          {merchant.demo ? (
            <Link className="btn btn-ghost btn-sm" to="/pay/demo">
              <FlaskConical size={14} /> Open checkout
            </Link>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => amountRef.current?.focus()}
              type="button"
            >
              <Link2 size={14} /> New link
            </button>
          )}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="metric-label">Collected</div>
          <div className="stat-value">{usd(merchant.stats.settledUsdc, 2)}</div>
          <div className="tiny faint">
            ≈ {naira(merchant.stats.collectedNgn)} from {merchant.stats.payments} payment
            {merchant.stats.payments === 1 ? "" : "s"}
          </div>
        </div>
        <div className="stat-card">
          <div className="metric-label">Open links</div>
          <div className="stat-value">{merchant.stats.openInvoices}</div>
          <div className="tiny faint">
            {openInvoices.length > 0 ? "Waiting on customers" : "All settled"}
          </div>
        </div>
        <div className="stat-card">
          <div className="metric-label">Naira rate</div>
          <div className="stat-value">₦{rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })}</div>
          <div className={"tiny " + (merchant.demo ? "faint" : "faint")}>
            per $1 · CoinGecko
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <section className="card">
          <div className="spread" style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 650, fontSize: 17 }}>Checkout links</div>
            <div className="tabbar" style={{ marginBottom: 0 }}>
              {(["all", "open", "paid"] as Filter[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  className={filter === option ? "active" : ""}
                  onClick={() => setFilter(option)}
                >
                  {option === "all" ? "All" : option === "open" ? "Open" : "Paid"}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <Link2 size={20} />
              <div>
                <div style={{ fontWeight: 650 }}>No {filter === "all" ? "" : filter} links yet</div>
                <div className="small muted">Create one on the right — it takes a second.</div>
              </div>
            </div>
          ) : (
            <div className="invoice-list">
              {filtered.map((invoice) => (
                <div key={invoice.id} className="invoice-row">
                  <div className="invoice-icon">
                    {invoice.status === "paid" ? <Check size={14} strokeWidth={3} /> : <Link2 size={14} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="invoice-top">
                      <span className="invoice-amount">{naira(invoice.amountNgn)}</span>
                      <span className={"chip " + (invoice.status === "paid" ? "chip-green" : "chip-amber")}>
                        {invoice.status === "paid" ? "paid" : "open"}
                      </span>
                    </div>
                    <div className="tiny muted invoice-note">
                      {invoice.note} · {dateShort(invoice.createdAt)}
                      {invoice.payment ? " · paid with " + invoice.payment.tokenSymbol : ""}
                    </div>
                  </div>
                  <div className="row invoice-actions" style={{ gap: 6 }}>
                    {invoice.status === "paid" ? (
                      <Link className="btn btn-ghost btn-sm" to={"/pay/" + invoice.id}>
                        Receipt
                      </Link>
                    ) : (
                      <>
                        <button
                          className="btn btn-ghost btn-sm"
                          type="button"
                          onClick={() => void copyInvoiceLink(invoice)}
                        >
                          {copiedId === invoice.id ? <Check size={13} /> : <Copy size={13} />}
                          {copiedId === invoice.id ? "Copied" : "Copy"}
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          type="button"
                          onClick={() => setShare(invoice)}
                        >
                          <QrCode size={13} /> Share
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="spread" style={{ marginTop: 14, flexWrap: "wrap", gap: 8 }}>
            <span className="tiny faint">Links never expire. Quotes lock for 90 seconds at payment.</span>
            <button
              className="link-button"
              type="button"
              onClick={() => setRefreshTick((value) => value + 1)}
            >
              Refresh
            </button>
          </div>
        </section>

        <aside className="stack">
          {merchant.demo ? (
            <div className="card demo-card">
              <div className="row" style={{ gap: 8 }}>
                <FlaskConical size={16} color="var(--green)" />
                <strong style={{ fontSize: 15 }}>This is the demo store</strong>
              </div>
              <p className="small muted" style={{ margin: "8px 0 12px", lineHeight: 1.55 }}>
                Real CoinGecko quotes, fixed wallet balances and a simulated settlement. Share the
                sandbox link to show the whole flow.
              </p>
              <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                <Link className="btn btn-primary btn-sm" to="/pay/demo">
                  Run sandbox checkout <ArrowRight size={13} />
                </Link>
                {openInvoices[0] ? (
                  <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => setShare(openInvoices[0])}
                  >
                    <QrCode size={13} /> Share link
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="card">
            <div className="spread" style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 650, fontSize: 16 }}>New checkout link</div>
              <Store size={16} color="var(--green)" />
            </div>
            <form onSubmit={createInvoice} className="stack" style={{ gap: 12 }}>
              <div className="field">
                <label className="label" htmlFor="amount">Amount in naira</label>
                <div className="naira-input">
                  <span>₦</span>
                  <input
                    id="amount"
                    ref={amountRef}
                    className="input"
                    inputMode="decimal"
                    placeholder="35,000"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </div>
                {amount.length > 0 && Number.isFinite(parsed) ? (
                  <span className="tiny faint">
                    Customer sees ≈ {usd(parsed / rate)} before the token quote
                  </span>
                ) : (
                  <span className="tiny faint">₦100 to ₦10,000,000</span>
                )}
              </div>
              <div className="field">
                <label className="label" htmlFor="note">What is it for?</label>
                <textarea
                  id="note"
                  className="textarea"
                  placeholder="Catering deposit · 30 guests"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={140}
                  rows={2}
                />
              </div>
              {formError ? <div className="alert alert-red">{formError}</div> : null}
              <button className="btn btn-primary btn-block" type="submit" disabled={creating || !amountValid}>
                {creating ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
                {creating ? "Creating link…" : "Create link & show QR"}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="spread" style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 650, fontSize: 16 }}>Payout wallet</div>
              <Wallet size={16} color="var(--green)" />
            </div>
            {editingPayout ? (
              <form onSubmit={savePayout} className="stack" style={{ gap: 8 }}>
                <input
                  className="input input-mono"
                  value={payoutDraft}
                  onChange={(event) => setPayoutDraft(event.target.value)}
                  spellCheck={false}
                  aria-label="Payout wallet address"
                />
                {payoutError ? <div className="alert alert-red">{payoutError}</div> : null}
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn btn-primary btn-sm" type="submit" disabled={savingPayout}>
                    {savingPayout ? "Saving…" : "Save"}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => {
                      setEditingPayout(false);
                      setPayoutDraft(merchant.payoutWallet);
                      setPayoutError(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="payout-address mono">{merchant.payoutWallet}</div>
                <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => void copyPayout()}>
                    {payoutCopied ? <Check size={13} /> : <Copy size={13} />}
                    {payoutCopied ? "Copied" : "Copy"}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => {
                      setEditingPayout(true);
                      setPayoutDraft(merchant.payoutWallet);
                    }}
                  >
                    <Pencil size={13} /> Change
                  </button>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={"https://solscan.io/account/" + merchant.payoutWallet}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Solscan <ArrowUpRight size={13} />
                  </a>
                </div>
                <p className="tiny faint" style={{ marginTop: 10, lineHeight: 1.5 }}>
                  USDC from every payment arrives here directly. NairaLink never holds funds.
                </p>
              </>
            )}
          </div>

          <div className="card">
            <div className="spread" style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 650, fontSize: 16 }}>Recent payouts</div>
            </div>
            {merchant.stats.payments === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>
                No payments yet. Your first USDC payout will show up here.
              </p>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {invoices
                  .filter((invoice) => invoice.payment)
                  .slice(0, 5)
                  .map((invoice) => (
                    <div key={invoice.id} className="payout-row">
                      <div className="panel-icon"><Check size={12} strokeWidth={3} /></div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="tiny" style={{ fontWeight: 650 }}>
                          {invoice.payment?.tokenSymbol ? "Paid with " + invoice.payment.tokenSymbol : "Payment"}
                        </div>
                        <div className="tiny faint">{dateShort(invoice.paidAt || invoice.createdAt)}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="tiny" style={{ fontWeight: 700 }}>
                          {usd(Number(invoice.payment?.usdcAmount ?? 0))}
                        </div>
                        <div className="tiny faint">USDC</div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {share ? (
        <ShareInvoiceSheet
          invoice={share}
          merchantName={merchant.name}
          onClose={() => setShare(null)}
        />
      ) : null}
    </main>
  );
}
