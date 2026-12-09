import { RefreshCw } from "lucide-react";
import type { Portfolio, PortfolioToken } from "../../shared/types";
import { naira, tokenAmount, usd } from "../lib/format";
import { TokenAvatar } from "./TokenAvatar";

export function TokenPicker({
  portfolio,
  selectedMint,
  onSelect,
  disabled,
  onRefresh,
  refreshing,
}: {
  portfolio: Portfolio;
  selectedMint: string | null;
  onSelect: (token: PortfolioToken) => void;
  disabled?: boolean;
  onRefresh: () => void;
  refreshing?: boolean;
}) {
  const tokens = portfolio.tokens.filter((token) => token.amount > 0);

  return (
    <div>
      <div className="spread" style={{ marginBottom: 12 }}>
        <div>
          <div style={{ fontWeight: 650 }}>{portfolio.label || "Your wallet"}</div>
          <div className="tiny muted">
            {tokenAmount(portfolio.solBalance, 4)} SOL · {usd(tokens.reduce((sum, t) => sum + t.usdValue, 0))}
          </div>
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={onRefresh}
          disabled={refreshing}
          type="button"
        >
          <RefreshCw size={14} className={refreshing ? "spin" : undefined} /> Refresh
        </button>
      </div>

      <div className="token-list">
        {tokens.map((token) => (
          <button
            key={token.mint}
            type="button"
            className={`token-row ${selectedMint === token.mint ? "selected" : ""}`}
            onClick={() => onSelect(token)}
            disabled={disabled}
          >
            <TokenAvatar image={token.image} symbol={token.symbol} />
            <span className="token-meta">
              <span className="token-name">
                {token.name} <span className="faint" style={{ fontWeight: 500 }}>{token.symbol}</span>
              </span>
              <span className="token-sub">
                {tokenAmount(token.amount, 4)} {token.symbol}
                {token.market === "fixture" ? <span className="chip" style={{ padding: "1px 6px", fontSize: 10 }}>fixture</span> : null}
              </span>
            </span>
            <span className="amount-right">
              <span style={{ fontWeight: 650, display: "block" }}>{usd(token.usdValue)}</span>
              <span className="tiny muted">{naira(token.ngnValue)}</span>
            </span>
          </button>
        ))}
      </div>

      {tokens.length === 0 ? (
        <div className="alert" style={{ marginTop: 12 }}>
          No token balances found in this wallet. Add SOL or USDC to continue.
        </div>
      ) : null}
    </div>
  );
}
