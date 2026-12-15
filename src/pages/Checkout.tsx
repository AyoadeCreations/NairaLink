import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FlaskConical,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import type {
  InvoiceView,
  PaymentView,
  Portfolio,
  PortfolioToken,
  Quote,
} from "../../shared/types";
import { api, ApiError, type ReadyInvoice } from "../lib/api";
import { initial, naira, shortAddress, usd } from "../lib/format";
import { NairaAmount } from "../components/NairaAmount";
import { useWallet, WalletError, phantomBrowseUrl } from "../lib/wallet";
import { Sheet } from "../components/Modal";
import { TokenPicker } from "../components/TokenPicker";
import { QuotePanel } from "../components/QuotePanel";
import { TokenCheck } from "../components/TokenCheck";
import { ReceiptCard } from "../components/ReceiptCard";

type Phase = "idle" | "preparing" | "signing" | "verifying";
const WSOL = "So11111111111111111111111111111111111111112";

function errorText(error: unknown): string {
  if (error instanceof WalletError) return error.message;
  if (error instanceof ApiError) {
    if (error.code === "QUOTE_EXPIRED" || error.code === "PRICE_MOVED") {
      return "That price moved. We pulled a fresh quote — review it and try again.";
    }
    return error.message;
  }
  if (error instanceof Error) {
    if (error.name === "AbortError") return "";
    return error.message;
  }
  return "Something went wrong. Try again.";
}

export default function CheckoutPage({ slugOverride }: { slugOverride?: string }) {
  const params = useParams();
  const invoiceId = slugOverride ?? params.invoiceId ?? "";
  const wallet = useWallet();

  const [invoice, setInvoice] = useState<InvoiceView | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [selected, setSelected] = useState<PortfolioToken | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [receipt, setReceipt] = useState<PaymentView | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [portfolioBusy, setPortfolioBusy] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [reloadKey, setReloadKey] = useState(0);
  const autoTried = useRef(false);

  const paying = phase !== "idle";

  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError(null);
    setQuote(null);
    setSelected(null);
    setReceipt(null);
    autoTried.current = false;

    async function load() {
      try {
        if (invoiceId === "demo") {
          const boot = await api.sandboxBootstrap(controller.signal);
          if (!live) return;
          setInvoice(boot.invoice);
          setPortfolio(boot.portfolio);
          if (boot.invoice.payment) setReceipt(boot.invoice.payment);
        } else {
          const next = await api.invoice(invoiceId, controller.signal);
          if (!live) return;
          setInvoice(next);
          if (next.payment) setReceipt(next.payment);
        }
      } catch (caught) {
        if (!live) return;
        if (caught instanceof ApiError && caught.status === 404) {
          setNotFound(true);
        } else {
          setError(errorText(caught));
        }
      } finally {
        if (live) setLoading(false);
      }
    }

    void load();
    return () => {
      live = false;
      controller.abort();
    };
  }, [invoiceId, reloadKey]);

  useEffect(() => {
    if (!invoice) return;
    document.title = invoice.merchant.name + " · " + naira(invoice.amountNgn) + " · NairaLink";
    return () => {
      document.title = "NairaLink — Price in naira. Get paid in USDC.";
    };
  }, [invoice]);

  useEffect(() => {
    if (!quote) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [quote]);

  useEffect(() => {
    if (!invoice || invoice.sandbox || invoice.status === "paid") return;
    if (!wallet.address) {
      setPortfolio(null);
      return;
    }
    let live = true;
    const controller = new AbortController();
    setPortfolioBusy(true);
    setPortfolioError(null);
    api
      .portfolio(wallet.address, controller.signal)
      .then((next) => {
        if (live) setPortfolio(next);
      })
      .catch((caught) => {
        if (live) setPortfolioError(errorText(caught));
      })
      .finally(() => {
        if (live) setPortfolioBusy(false);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [invoice, wallet.address]);

  const refreshPortfolio = useCallback(async () => {
    setPortfolioBusy(true);
    setPortfolioError(null);
    try {
      if (invoice?.sandbox) {
        const boot = await api.sandboxBootstrap();
        setPortfolio(boot.portfolio);
      } else if (wallet.address) {
        setPortfolio(await api.portfolio(wallet.address));
      }
    } catch (caught) {
      setPortfolioError(errorText(caught));
    } finally {
      setPortfolioBusy(false);
    }
  }, [invoice?.sandbox, wallet.address]);

  const chooseToken = useCallback(
    async (token: PortfolioToken) => {
      if (paying || quoteBusy) return;
      setSelected(token);
      setQuote(null);
      setError(null);
      setQuoteBusy(true);
      try {
        const next = await api.quote(invoiceId, token.mint);
        setQuote(next);
        setNow(Date.now());
      } catch (caught) {
        setError(errorText(caught));
      } finally {
        setQuoteBusy(false);
      }
    },
    [invoiceId, paying, quoteBusy]
  );

  useEffect(() => {
    if (autoTried.current) return;
    if (!invoice || invoice.status !== "open" || !invoice.sandbox || !portfolio) return;
    if (selected || quoteBusy) return;
    autoTried.current = true;
    const sol = portfolio.tokens.find((token) => token.mint === WSOL) ?? portfolio.tokens[0];
    if (sol) void chooseToken(sol);
  }, [invoice, portfolio, selected, quoteBusy, chooseToken]);

  const refreshQuote = useCallback(async () => {
    if (!selected) return;
    setError(null);
    setQuoteBusy(true);
    try {
      const next = await api.quote(invoiceId, selected.mint);
      setQuote(next);
      setNow(Date.now());
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setQuoteBusy(false);
    }
  }, [invoiceId, selected]);

  const handleConnect = useCallback(async () => {
    setError(null);
    try {
      await wallet.connect();
    } catch (caught) {
      if (caught instanceof WalletError && caught.code === "WALLET_NOT_FOUND") {
        setInstallOpen(true);
        return;
      }
      setError(errorText(caught));
    }
  }, [wallet]);

  const pay = useCallback(async () => {
    if (!invoice || !quote || !selected || paying) return;
    if (quote.verdict === "blocked") return;
    if (quote.expiresAt <= Date.now()) {
      await refreshQuote();
      return;
    }
    setError(null);
    try {
      if (invoice.sandbox) {
        setPhase("verifying");
        await new Promise((resolve) => window.setTimeout(resolve, 850));
        const signature = "SANDBOX-" + Date.now().toString(36).toUpperCase();
        const result = await api.confirm(invoice.id, { quoteId: quote.id, signature });
        finish(result);
      } else {
        let payer = wallet.address;
        if (!payer) {
          setPhase("preparing");
          payer = await wallet.connect();
        }
        if (!payer) throw new WalletError("WALLET_NOT_FOUND", "Connect a wallet to continue.");
        setPhase("preparing");
        const prepared = await api.prepare(invoice.id, { quoteId: quote.id, wallet: payer });
        setPhase("signing");
        const signature = await wallet.signAndSend(prepared.transaction);
        setPhase("verifying");
        const result = await api.confirm(invoice.id, { quoteId: quote.id, signature });
        finish(result);
      }
    } catch (caught) {
      setError(errorText(caught));
      if (
        caught instanceof ApiError &&
        (caught.code === "QUOTE_EXPIRED" || caught.code === "PRICE_MOVED")
      ) {
        await refreshQuote();
      }
    } finally {
      setPhase("idle");
    }

    function finish(result: ReadyInvoice) {
      setReceipt(result.payment);
      setInvoice(result.invoice);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [invoice, paying, quote, refreshQuote, selected, wallet]);

  const resetDemo = useCallback(async () => {
    setResetting(true);
    setError(null);
    try {
      await api.resetSandbox();
      setReceipt(null);
      setInvoice(null);
      setPortfolio(null);
      autoTried.current = false;
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setResetting(false);
    }
  }, []);

  if (loading) {
    return (
      <main className="page">
        <div className="checkout">
          <div className="checkout-head">
            <div className="skeleton" style={{ width: 100, height: 18 }} />
            <div className="skeleton" style={{ width: 120, height: 26, borderRadius: 20 }} />
          </div>
          <div className="card">
            <div className="skeleton" style={{ width: "40%", height: 14 }} />
            <div className="skeleton" style={{ width: "55%", height: 54, marginTop: 14 }} />
            <div className="skeleton" style={{ width: "100%", height: 90, marginTop: 22 }} />
            <div className="skeleton" style={{ width: "100%", height: 48, marginTop: 22, borderRadius: 24 }} />
          </div>
        </div>
      </main>
    );
  }

  if (notFound || !invoice) {
    return (
      <main className="page page-narrow">
        <div style={{ paddingTop: 50 }}>
          <span className="eyebrow">Checkout link</span>
          <h1 className="title" style={{ fontSize: 46 }}>Link not found.</h1>
          <p className="lede">{error || "This payment link does not exist or has been removed."}</p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <Link className="btn btn-primary" to="/">Back home</Link>
            <Link className="btn btn-ghost" to="/pay/demo">Try a sample payment</Link>
          </div>
        </div>
      </main>
    );
  }

  const rate = quote?.rate.ngnPerUsd ?? portfolio?.rate.ngnPerUsd ?? 1354.47;
  const expired = Boolean(quote && quote.expiresAt <= now);
  const remaining = quote ? quote.expiresAt - now : 0;
  const merchant = invoice.merchant;

  return (
    <main className="page">
      <div className="checkout" style={{ maxWidth: 1000 }}>
        <div className="checkout-head">
          <Link to="/" className="small muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <ArrowLeft size={15} /> NairaLink checkout
          </Link>
          <div className="row" style={{ gap: 8 }}>
            {invoice.sandbox ? (
              <span className="chip chip-green"><FlaskConical size={13} /> Test payment</span>
            ) : invoice.status === "paid" ? (
              <span className="chip chip-green"><Check size={13} /> Paid</span>
            ) : wallet.address ? (
              <button
                type="button"
                className="chip"
                onClick={() => void wallet.disconnect()}
                title="Disconnect wallet"
                style={{ cursor: "pointer" }}
              >
                <Wallet size={13} /> {shortAddress(wallet.address)}
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleConnect}>
                <Wallet size={14} /> {wallet.connecting ? "Connecting…" : "Connect wallet"}
              </button>
            )}
          </div>
        </div>

        {invoice.sandbox ? (
          <div className="sandbox-banner">
            <FlaskConical size={17} />
            <div style={{ flex: 1 }}>
              <strong>Test payment.</strong> Live prices; settlement is simulated. No funds move.
            </div>
          </div>
        ) : null}

        <div className="checkout-grid">
          <aside className="checkout-summary">
            <div className="card">
              <div className="merchant-hero">
                <div className="merchant-avatar">{initial(merchant.name)}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="merchant-name">{merchant.name}</div>
                  <div className="tiny muted">
                    {merchant.demo ? "Example store" : "Merchant"} ·{" "}
                    {invoice.status === "paid" ? "paid" : "awaiting payment"}
                  </div>
                </div>
                <ShieldCheck size={19} color="var(--green)" />
              </div>

              <div className="amount-label">{invoice.status === "paid" ? "Amount paid" : "Amount due"}</div>
              <div className="amount-serif"><NairaAmount value={invoice.amountNgn} /></div>
              <div className="small muted">
                ≈ {usd(invoice.amountNgn / rate)} at ₦
                {rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })}/$1
              </div>

              <div className="hr" />
              <div
                className="tiny muted"
                style={{ textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 650 }}
              >
                For
              </div>
              <div style={{ fontWeight: 600, fontSize: 16, marginTop: 2 }}>{invoice.note}</div>

              <div className="hr" />
              <div className="payside" style={{ fontSize: 12.5 }}>
                <Lock size={14} />
                <span>Payment goes directly to the merchant's wallet.</span>
              </div>

              <div className="summary-steps">
                {invoice.status !== "paid" ? (
                  <>
                    <Step done={Boolean(selected)} index="1" text="Choose a payment token" />
                    <Step done={Boolean(quote)} index="2" text="Review amount and fees" />
                    <Step done={Boolean(receipt)} index="3" text="Approve in your wallet" />
                  </>
                ) : null}
              </div>

            </div>

            <div className="card summary-note">
              <div className="row" style={{ alignItems: "flex-start", gap: 9 }}>
                <Info size={16} color="var(--green)" style={{ flex: "none", marginTop: 2 }} />
                <div className="small muted" style={{ lineHeight: 1.55 }}>
                  NairaLink never holds your money. It builds the payment, checks that the token can
                  settle, and verifies the USDC arrived — then gets out of the way.
                </div>
              </div>
            </div>
          </aside>

          <section className="checkout-main">
            {receipt ? (
              <ReceiptCard
                payment={receipt}
                invoice={invoice}
                onReset={invoice.sandbox ? resetDemo : undefined}
                resetting={resetting}
              />
            ) : invoice.status === "paid" ? (
              <div className="card">
                <div className="success-mark" style={{ width: 58, height: 58 }}>
                  <Check size={26} strokeWidth={3} />
                </div>
                <h2 className="section-title" style={{ fontSize: 30 }}>Already paid.</h2>
                <p className="muted small">
                  This invoice has been settled. Ask {merchant.name} for a new checkout link if you
                  need to pay again.
                </p>
                <Link className="btn btn-ghost" to="/pay/demo">Try a sample payment</Link>
              </div>
            ) : quote && selected ? (
              <QuotePanel
                quote={quote}
                selected={selected}
                remaining={remaining}
                expired={expired}
                paying={paying}
                phase={phase}
                error={error}
                onPay={() => void pay()}
                onRefresh={() => void refreshQuote()}
                onChangeToken={() => {
                  setQuote(null);
                  setSelected(null);
                  setError(null);
                }}
              />
            ) : (
              <div className="card">
                <div className="spread" style={{ marginBottom: 6 }}>
                  <div>
                    <div className="amount-label">Step 1 of 3</div>
                    <h2 className="section-title" style={{ fontSize: 30, margin: "2px 0 0" }}>
                      What are you paying with?
                    </h2>
                  </div>
                  <span className="chip">Supported tokens</span>
                </div>
                <p className="small muted" style={{ marginTop: 0 }}>
                  Choose a token you hold. We'll quote the exact ₦
                  {invoice.amountNgn.toLocaleString("en-NG")} in that token, including the swap fee
                  and price impact — before you sign anything.
                </p>

                {!invoice.sandbox && !wallet.address ? (
                  <div className="connect-box">
                    <div className="connect-icon">
                      {wallet.icon ? (
                        <img src={wallet.icon} alt="" width={38} height={38} />
                      ) : (
                        <Wallet size={20} />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 650 }}>
                        {wallet.installed ? `Connect ${wallet.name}` : "Connect your Solana wallet"}
                      </div>
                      <div className="tiny muted">
                        We read public balances only. Your keys never leave your wallet.
                      </div>
                    </div>
                    <button className="btn btn-primary btn-sm" onClick={handleConnect} type="button">
                      {wallet.connecting ? <Loader2 size={14} className="spin" /> : null}
                      {wallet.connecting ? "Connecting" : wallet.installed ? "Connect" : "Get a wallet"}
                    </button>
                  </div>
                ) : null}

                {portfolioBusy && !portfolio ? (
                  <div style={{ marginTop: 18 }}>
                    <div className="skeleton" style={{ height: 54 }} />
                    <div className="skeleton" style={{ height: 54, marginTop: 8 }} />
                  </div>
                ) : null}

                {portfolioError ? (
                  <div className="alert alert-red" style={{ marginTop: 14 }}>
                    {portfolioError}{" "}
                    <button
                      type="button"
                      onClick={() => void refreshPortfolio()}
                      style={{
                        border: 0,
                        background: "none",
                        color: "inherit",
                        textDecoration: "underline",
                        cursor: "pointer",
                      }}
                    >
                      Retry
                    </button>
                  </div>
                ) : null}

                {portfolio ? (
                  <div style={{ marginTop: 18 }}>
                    <TokenPicker
                      portfolio={portfolio}
                      selectedMint={null}
                      onSelect={(token) => void chooseToken(token)}
                      disabled={quoteBusy}
                      onRefresh={() => void refreshPortfolio()}
                      refreshing={portfolioBusy}
                    />
                  </div>
                ) : null}

                {quoteBusy ? (
                  <div className="pricing-row">
                    <Loader2 size={16} className="spin" />
                    <span>Pricing this invoice in your token…</span>
                  </div>
                ) : null}

                {error ? (
                  <div className="alert alert-red" style={{ marginTop: 14 }} role="alert">
                    {error}
                  </div>
                ) : null}

                <TokenCheck invoiceId={invoice.id} />

                <div className="data-foot" style={{ marginTop: 16 }}>
                  <span className="data-tag">Live market price</span>
                  <span className="data-tag data-tag-neutral">90-second quote</span>
                  <span className="data-tag data-tag-neutral">Direct to merchant</span>
                </div>
              </div>
            )}

          </section>
        </div>

        <div className="checkout-footer-note">
          <ShieldCheck size={14} /> Your wallet approves the payment. NairaLink never holds your funds.
        </div>
      </div>

      {installOpen ? (
        <Sheet
          title="Connect a Solana wallet"
          subtitle="Paying from your phone? Open this page inside your wallet app."
          onClose={() => setInstallOpen(false)}
        >
          <a
            className="btn btn-primary btn-block"
            href={phantomBrowseUrl(window.location.href)}
            target="_blank"
            rel="noreferrer noopener"
          >
            <Smartphone size={16} /> Open this page in Phantom
          </a>
          <p className="tiny faint" style={{ margin: "14px 0 8px" }}>
            No wallet yet? Install one of these, then come back to this page.
          </p>
          <div className="wallet-options">
            <a href="https://phantom.app/download" target="_blank" rel="noreferrer noopener">
              <span className="wallet-option-mark">P</span>
              <span style={{ flex: 1 }}>
                <strong>Phantom</strong>
                <span className="tiny muted" style={{ display: "block" }}>Most popular</span>
              </span>
              <ExternalLink size={14} />
            </a>
            <a href="https://solflare.com/download" target="_blank" rel="noreferrer noopener">
              <span className="wallet-option-mark" style={{ background: "#f6b73c" }}>S</span>
              <span style={{ flex: 1 }}>
                <strong>Solflare</strong>
                <span className="tiny muted" style={{ display: "block" }}>Web and mobile</span>
              </span>
              <ExternalLink size={14} />
            </a>
            <a href="https://backpack.app/downloads" target="_blank" rel="noreferrer noopener">
              <span className="wallet-option-mark" style={{ background: "#e05a47" }}>B</span>
              <span style={{ flex: 1 }}>
                <strong>Backpack</strong>
                <span className="tiny muted" style={{ display: "block" }}>Desktop and mobile</span>
              </span>
              <ExternalLink size={14} />
            </a>
          </div>
          <Link
            className="btn btn-ghost btn-block"
            style={{ marginTop: 8 }}
            to="/pay/demo"
            onClick={() => setInstallOpen(false)}
          >
            Try a sample payment instead
          </Link>
          <p className="tiny faint" style={{ textAlign: "center", marginTop: 12 }}>
            NairaLink will never ask for your seed phrase.
          </p>
        </Sheet>
      ) : null}
    </main>
  );
}

function Step({ done, index, text }: { done: boolean; index: string; text: string }) {
  return (
    <div className={"summary-step" + (done ? " done" : "")}>
      <span className="summary-step-mark">{done ? <Check size={11} strokeWidth={3} /> : index}</span>
      <span>{text}</span>
    </div>
  );
}
