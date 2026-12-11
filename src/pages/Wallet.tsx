import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Info, Loader2, RefreshCw, ShieldCheck, Wallet as WalletIcon } from "lucide-react";
import type { Portfolio } from "../../shared/types";
import { api, ApiError } from "../lib/api";
import { naira, shortAddress, tokenAmount, usd } from "../lib/format";
import { TokenAvatar } from "../components/TokenAvatar";
import { AttributionBadge } from "../components/Modal";

const SAMPLE = "9JyunqWs387VZU7FyhiQ5VcdgjPi9sXSuYJb9VC9oEdb";

export default function WalletPage() {
  const [address, setAddress] = useState("");
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sandbox, setSandbox] = useState(true);

  useEffect(() => {
    void loadSandbox();
  }, []);

  async function loadSandbox() {
    setLoading(true);
    setError(null);
    setSandbox(true);
    try {
      const boot = await api.sandboxBootstrap();
      setPortfolio(boot.portfolio);
      setAddress("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load the sample wallet.");
    } finally {
      setLoading(false);
    }
  }

  async function lookup(event: FormEvent) {
    event.preventDefault();
    const owner = address.trim();
    if (!owner) return;
    if (owner.length < 32 || owner.length > 44) {
      setError("That doesn't look like a Solana address. Paste a wallet or token account address.");
      return;
    }
    setLoading(true);
    setError(null);
    setSandbox(false);
    try {
      const next = await api.portfolio(owner);
      setPortfolio(next);
    } catch (caught) {
      setPortfolio(null);
      setError(caught instanceof ApiError ? caught.message : "Could not read this wallet right now.");
    } finally {
      setLoading(false);
    }
  }

  async function refresh() {
    if (sandbox) {
      await loadSandbox();
      return;
    }
    if (!portfolio) return;
    setLoading(true);
    try {
      setPortfolio(await api.portfolio(portfolio.address));
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not refresh this wallet.");
    } finally {
      setLoading(false);
    }
  }

  const totalUsd = portfolio?.tokens.reduce((sum, token) => sum + token.usdValue, 0) ?? 0;
  const rate = portfolio?.rate.ngnPerUsd ?? 1354.47;

  return (
    <main className="page page-narrow">
      <div style={{ paddingTop: 28 }}>
        <span className="eyebrow">
          <span className="eyebrow-dot" /> Wallet inspector
        </span>
        <h1 className="title" style={{ fontSize: "clamp(38px, 6vw, 58px)" }}>
          See what a wallet <em>can actually pay.</em>
        </h1>
        <p className="lede">
          Paste any Solana address. NairaLink reads the public balances and prices each token in
          naira — no connection, no signature, no funds held by us.
        </p>

        <form onSubmit={lookup} className="wallet-search">
          <input
            className="input input-mono"
            placeholder="Solana wallet address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            aria-label="Solana wallet address"
            spellCheck={false}
          />
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading && !sandbox ? <Loader2 size={16} className="spin" /> : <WalletIcon size={16} />}
            Look up
          </button>
        </form>

        <div className="row" style={{ marginTop: 10, flexWrap: "wrap", gap: 10 }}>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => void loadSandbox()}>
            <RefreshCw size={13} /> Load sample wallet
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              setAddress(SAMPLE);
              setError(null);
            }}
          >
            Use a sample address
          </button>
          <span className="tiny faint">Read-only · mainnet balances</span>
        </div>

        {error ? (
          <div className="alert alert-red" style={{ marginTop: 16 }} role="alert">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="card" style={{ marginTop: 18 }}>
            <div className="skeleton" style={{ width: "45%", height: 24 }} />
            <div className="skeleton" style={{ width: "30%", height: 48, marginTop: 14 }} />
            <div className="skeleton" style={{ height: 170, marginTop: 22 }} />
          </div>
        ) : portfolio ? (
          <div className="card" style={{ marginTop: 18 }}>
            <div className="spread" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="chip chip-green">
                    {sandbox ? "Sample wallet" : "Read-only wallet"}
                  </span>
                  {portfolio.label ? <span className="chip">{portfolio.label}</span> : null}
                </div>
                <div className="wallet-total" style={{ marginTop: 12 }}>
                  <div>
                    <div className="amount-label">Token value</div>
                    <div className="amount-serif">{usd(totalUsd)}</div>
                    <div className="small muted">≈ {naira(totalUsd * rate)}</div>
                  </div>
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => void refresh()} disabled={loading}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>

            <div className="wallet-address">
              <span className="mono">{portfolio.address === "sandbox" ? "Sample wallet · fixed demo balances" : portfolio.address}</span>
              {portfolio.address !== "sandbox" ? (
                <span className="tiny muted">{shortAddress(portfolio.address, 6)}</span>
              ) : null}
            </div>

            <div className="hr" />

            <div className="spread" style={{ marginBottom: 4 }}>
              <div style={{ fontWeight: 650 }}>Tokens</div>
              <span className="tiny faint">
                {portfolio.tokens.filter((token) => token.amount > 0).length} with a balance
              </span>
            </div>

            <div className="token-list">
              {portfolio.tokens
                .filter((token) => token.amount > 0)
                .map((token) => (
                  <div className="token-row" key={token.mint} style={{ cursor: "default" }}>
                    <TokenAvatar image={token.image} symbol={token.symbol} />
                    <div className="token-meta">
                      <div className="token-name">
                        {token.name} <span className="faint" style={{ fontWeight: 500 }}>{token.symbol}</span>
                      </div>
                      <div className="token-sub">
                        {tokenAmount(token.amount, 4)} {token.symbol}
                        <span className={"data-tag" + (token.market === "live" ? "" : " data-tag-neutral")}>
                          {token.market === "live" ? "live price" : token.market}
                        </span>
                      </div>
                    </div>
                    <div className="amount-right">
                      <div style={{ fontWeight: 650 }}>{usd(token.usdValue)}</div>
                      <div className="tiny muted">{naira(token.ngnValue)}</div>
                    </div>
                  </div>
                ))}
            </div>

            <div className="exit-note" style={{ marginTop: 14 }}>
              <Info size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>
                A balance is not the same as a usable payment. At checkout, NairaLink also checks
                pool depth, price impact, recent sellers, token controls and pool age before it lets
                this wallet pay.
              </div>
            </div>

            <div className="row" style={{ marginTop: 16, flexWrap: "wrap" }}>
              <Link className="btn btn-primary" to="/pay/demo">
                Open a test checkout <ArrowRight size={15} />
              </Link>
              <span className="tiny faint" style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
                <ShieldCheck size={13} /> We never ask for your seed phrase.
              </span>
            </div>
          </div>
        ) : null}

        <div className="spread" style={{ marginTop: 18, fontSize: 12 }}>
          <span className="tiny faint">
            ₦{rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })} per $1
          </span>
          <AttributionBadge />
        </div>

        {portfolio ? (
          <p className="tiny faint" style={{ marginTop: 12, lineHeight: 1.6 }}>
            {sandbox
              ? "These balances are fixed demo values. Prices are live from CoinGecko where available."
              : "Balances are read from the public Solana blockchain. NairaLink cannot move funds from this wallet."}
          </p>
        ) : null}
      </div>
    </main>
  );
}
