import { ArrowDown, Clock3, Info, Lock, RotateCw, Wallet } from "lucide-react";
import type { PortfolioToken, Quote } from "../../shared/types";
import { countdown, naira, percent, tokenAmount, usd } from "../lib/format";
import { CheckDot, VerdictPill } from "./Status";
import { TokenAvatar } from "./TokenAvatar";

const KEY_CHECKS = ["rate", "liquidity", "impact", "authority"];

export function QuotePanel({
  quote,
  selected,
  remaining,
  expired,
  paying,
  phase,
  error,
  onPay,
  onRefresh,
  onChangeToken,
}: {
  quote: Quote;
  selected: PortfolioToken;
  remaining: number;
  expired: boolean;
  paying: boolean;
  phase: "idle" | "preparing" | "signing" | "verifying";
  error: string | null;
  onPay: () => void;
  onRefresh: () => void;
  onChangeToken: () => void;
}) {
  const checks = new Map(quote.checks.map((check) => [check.id, check]));
  const keyChecks = KEY_CHECKS.map((id) => checks.get(id)).filter(Boolean) as Quote["checks"];
  const warnings = quote.checks.filter((check) => check.status === "warn");
  const enough = hasEnough(selected, quote);
  const blocked = quote.verdict === "blocked";

  const phaseLabel =
    phase === "preparing"
      ? "Building the transaction…"
      : phase === "signing"
        ? "Approving in your wallet…"
        : phase === "verifying"
          ? "Checking the payment…"
          : null;

  const buttonLabel =
    paying && phaseLabel
      ? phaseLabel
      : blocked
        ? "This token can't be used right now"
        : expired
          ? "Refresh this quote"
          : !enough
            ? "Not enough " + selected.symbol
            : "Pay " + naira(quote.ngnAmount);

  const disabled = paying || blocked || (expired ? false : !enough);

  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 4 }}>
        <VerdictPill verdict={quote.verdict} />
        <span className="lock-pill">
          <Clock3 size={12} />
          {expired ? "Quote expired" : "Rate locked " + countdown(remaining)}
        </span>
      </div>

      <div className="amount-hero" style={{ paddingBottom: 12 }}>
        <div className="amount-label">You pay</div>
        <div className="amount-serif">
          {tokenAmount(quote.tokenAmount, 6)}{" "}
          <span style={{ fontSize: 20, fontFamily: "var(--font-sans)", fontWeight: 600 }}>
            {selected.symbol}
          </span>
        </div>
        <div className="small muted">
          ≈ {usd(quote.tokenAmountUsd)} for a {naira(quote.ngnAmount)} invoice
        </div>
      </div>

      <div className="payside">
        <TokenAvatar image={quote.token.image} symbol={quote.token.symbol} size={28} />
        <span style={{ flex: 1 }}>
          Merchant gets <strong>{usd(quote.merchantReceivesUsdc, 2)} USDC</strong> in their wallet
        </span>
        <Lock size={14} />
      </div>

      <div className="answer-grid" style={{ marginTop: 14 }}>
        <div className="metric">
          <div className="metric-label">Total cost</div>
          <div className="metric-value">{usd(quote.totalCostUsd)}</div>
          <div className="tiny faint">
            incl. {percent(quote.feePct, 2)} pool fee + {usd(quote.networkFeeUsd, 3)} network
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Price impact</div>
          <div className="metric-value">
            {quote.impactPct < 0.01 ? "<0.01%" : percent(quote.impactPct)}
          </div>
          <div className="tiny faint">based on live pool depth</div>
        </div>
      </div>

      <div
        className={"verdict verdict-" + quote.verdict}
        style={{ marginTop: 14, padding: "16px 18px" }}
      >
        <div style={{ fontWeight: 700, fontSize: 14 }}>
          {blocked
            ? "This token can't settle cleanly right now."
            : quote.verdict === "caution"
              ? "You can pay — with one caution."
              : "You can pay with this token."}
        </div>
        <div className="small" style={{ marginTop: 4, lineHeight: 1.55 }}>
          {blocked
            ? quote.blockers[0] ||
              "This token did not pass one of the settlement checks. Pick a different token."
            : quote.verdict === "caution"
              ? warnings[0]?.detail ||
                "This token has thin liquidity, but the payment can still go through."
              : "There is enough liquidity for this payment and the token has no dangerous controls. Review the checks below."}
        </div>
      </div>

      {!enough ? (
        <div className="alert alert-amber" style={{ marginTop: 12 }}>
          This payment needs {tokenAmount(quote.tokenAmount, 6)} {selected.symbol}; you hold{" "}
          {tokenAmount(selected.amount, 4)}. Pick another token or top up this wallet.
        </div>
      ) : null}

      {error ? (
        <div className="alert alert-red" style={{ marginTop: 12 }} role="alert">
          {error}
        </div>
      ) : null}

      <button
        className="btn btn-primary btn-block"
        style={{ marginTop: 16 }}
        onClick={expired ? onRefresh : onPay}
        disabled={disabled}
        type="button"
      >
        {paying ? <RotateCw size={16} className="spin" /> : <Wallet size={16} />}
        {buttonLabel}
      </button>

      <div className="spread" style={{ marginTop: 10 }}>
        <div className="tiny faint" style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <Info size={12} /> You approve it in your own wallet.
        </div>
        <button
          type="button"
          onClick={onChangeToken}
          disabled={paying}
          style={{
            background: "transparent",
            border: 0,
            padding: 0,
            color: "var(--green)",
            fontWeight: 600,
            fontSize: 12.5,
            cursor: "pointer",
          }}
        >
          Pay with another token
        </button>
      </div>

      <div className="hr" />

      <div style={{ fontWeight: 650, fontSize: 14, marginBottom: 2 }}>The settlement checks</div>
      <div>
        {keyChecks.map((check) => (
          <div key={check.id} className="check-row">
            <CheckDot status={check.status} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{check.label}</div>
              <div className="tiny muted">{check.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <details style={{ marginTop: 8 }}>
        <summary style={{ color: "var(--green)" }}>
          All {quote.checks.length} checks and data sources
        </summary>
        <div style={{ marginTop: 8 }}>
          {quote.checks.map((check) => (
            <div key={check.id} className="check-row">
              <CheckDot status={check.status} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{check.label}</div>
                <div className="tiny muted">{check.detail}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14 }}>
          <div className="tiny" style={{ fontWeight: 650, marginBottom: 4 }}>Sources</div>
          {quote.sources.map((source) => (
            <div key={source.label} className="spread" style={{ padding: "4px 0", gap: 12 }}>
              <span className="tiny muted">{source.label}</span>
              <span
                className="tiny mono"
                style={{ color: "var(--ink-faint)", textAlign: "right", wordBreak: "break-all" }}
              >
                {source.endpoint}
              </span>
            </div>
          ))}
          {quote.dataNotes.map((note) => (
            <p key={note} className="tiny faint" style={{ margin: "8px 0 0" }}>
              {note}
            </p>
          ))}
          <p className="tiny faint" style={{ margin: "8px 0 0" }}>
            Pool data refreshed live. Quote id {quote.id}.
          </p>
        </div>
      </details>

      <div className="route-line" style={{ marginTop: 10 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <ArrowDown size={12} />{" "}
          {quote.paymentMethod === "direct"
            ? "Direct USDC transfer"
            : "Jupiter swap · Solana mainnet"}
        </span>
        <span>₦{quote.rate.ngnPerUsd.toFixed(2)} per $1</span>
      </div>
      <p className="tiny faint" style={{ margin: "8px 0 0" }}>
        Price data by{" "}
        <a
          href="https://www.coingecko.com/?utm_source=nairalink&utm_medium=referral"
          target="_blank"
          rel="noreferrer noopener"
        >
          CoinGecko
        </a>
        {" · "}On-chain data provided by{" "}
        <a
          href="https://www.geckoterminal.com/?utm_source=nairalink&utm_medium=referral"
          target="_blank"
          rel="noreferrer noopener"
        >
          GeckoTerminal
        </a>
      </p>
    </div>
  );
}

function hasEnough(selected: PortfolioToken, quote: Quote): boolean {
  try {
    const held = BigInt(selected.amountRaw || "0");
    const need = BigInt(quote.tokenAmountRaw || "0");
    if (held < need) return false;
    if (selected.mint === "So11111111111111111111111111111111111111112") {
      return held - need >= 2_000_000n;
    }
    return true;
  } catch {
    return selected.amount >= Number(quote.tokenAmount);
  }
}
