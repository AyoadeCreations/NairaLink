import { useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import type { Quote } from "../../shared/types";
import { CheckList, VerdictPill } from "./Status";
import { TokenAvatar } from "./TokenAvatar";

const headline: Record<Quote["verdict"], string> = {
  go: "This token passes every settlement check.",
  caution: "Payable, with a caution.",
  blocked: "NairaLink would refuse a payment in this token.",
};

/* Check any Solana token before paying with it. Nothing is paid or signed here:
   it runs the same live checks as a real quote and shows the verdict. */
export function TokenCheck({ invoiceId }: { invoiceId: string }) {
  const [mint, setMint] = useState("");
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    const value = mint.trim();
    if (!value || busy) return;
    setBusy(true);
    setQuote(null);
    setMessage(null);
    try {
      setQuote(await api.quote(invoiceId, value));
    } catch (caught) {
      setMessage(
        caught instanceof Error && caught.message
          ? caught.message
          : "We could not check this token right now."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div style={{ fontWeight: 650, fontSize: 14 }}>Check any token first</div>
      <p className="small muted" style={{ margin: "4px 0 10px" }}>
        Paste a Solana token address to see if it is safe to pay with. Nothing is paid.
      </p>
      <div className="row" style={{ gap: 8 }}>
        <input
          className="input"
          style={{ flex: 1, minWidth: 0 }}
          placeholder="Token address"
          value={mint}
          onChange={(event) => setMint(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void run();
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label="Solana token address"
        />
        <button className="btn btn-primary btn-sm" type="button" onClick={() => void run()} disabled={busy || !mint.trim()}>
          {busy ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
          {busy ? "Checking" : "Check"}
        </button>
      </div>

      {message ? (
        <div className="verdict verdict-blocked" style={{ marginTop: 12, padding: "14px 16px" }} role="status">
          <div style={{ fontWeight: 700, fontSize: 14 }}>No quote for this token.</div>
          <div className="small" style={{ marginTop: 4, lineHeight: 1.55 }}>{message}</div>
        </div>
      ) : null}

      {quote ? (
        <div style={{ marginTop: 14 }}>
          <div className="spread" style={{ marginBottom: 8 }}>
            <span className="row" style={{ gap: 8, alignItems: "center" }}>
              <TokenAvatar image={quote.token.image} symbol={quote.token.symbol} size={28} />
              <strong>{quote.token.symbol}</strong>
            </span>
            <VerdictPill verdict={quote.verdict} />
          </div>
          <div className={"verdict verdict-" + quote.verdict} style={{ padding: "14px 16px" }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{headline[quote.verdict]}</div>
            {quote.verdict === "blocked" && quote.blockers[0] ? (
              <div className="small" style={{ marginTop: 4, lineHeight: 1.55 }}>{quote.blockers[0]}</div>
            ) : null}
          </div>
          <div style={{ marginTop: 6 }}>
            <CheckList checks={quote.checks} />
          </div>
          <p className="tiny faint" style={{ margin: "8px 0 0" }}>
            Price data by{" "}
            <a href="https://www.coingecko.com/?utm_source=nairalink&utm_medium=referral" target="_blank" rel="noreferrer noopener">CoinGecko</a>
            {" · "}On-chain data provided by{" "}
            <a href="https://www.geckoterminal.com/?utm_source=nairalink&utm_medium=referral" target="_blank" rel="noreferrer noopener">GeckoTerminal</a>
          </p>
        </div>
      ) : null}
    </div>
  );
}
