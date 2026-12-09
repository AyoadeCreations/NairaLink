import { useEffect, useState } from "react";
import { createWallet } from "../lib/demo-wallet";
import { naira, usd } from "../lib/format";

type Sample = { symbol: string; usdValue: number; amountText: string };

const FALLBACK: Sample[] = [
  { symbol: "SOL", usdValue: 209.35, amountText: "3.42" },
  { symbol: "USDT", usdValue: 119.34, amountText: "120.00" },
  { symbol: "$WIF", usdValue: 106.59, amountText: "850" },
  { symbol: "USDC", usdValue: 64.2, amountText: "64.20" },
];

/** Illustrative wallet for merchants who have never held a token wallet. */
export function DemoWalletGuide({ rate }: { rate: number }) {
  const [wallet, setWallet] = useState<{ address: string } | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);

  useEffect(() => {
    createWallet()
      .then(setWallet)
      .catch(() => setWallet(null));
    fetch("/api/sandbox/bootstrap")
      .then((response) => response.json())
      .then((data) => {
        const tokens = (data.portfolio?.tokens ?? []) as Array<{
          symbol: string;
          usdValue: number;
          amount: number;
        }>;
        const next = tokens
          .filter((token) => token.usdValue > 0)
          .slice(0, 4)
          .map((token) => ({
            symbol: token.symbol,
            usdValue: token.usdValue,
            amountText:
              token.amount >= 1000
                ? Math.round(token.amount).toLocaleString("en-NG")
                : token.amount.toFixed(token.amount < 1 ? 3 : 2),
          }));
        if (next.length > 0) setSamples(next);
      })
      .catch(() => undefined);
  }, []);

  const rows = samples.length > 0 ? samples : FALLBACK;
  const total = rows.reduce((sum, row) => sum + row.usdValue, 0);

  return (
    <details className="guide">
      <summary>
        <span>New to Solana wallets? Here's what your customer sees</span>
        <span className="guide-chevron">+</span>
      </summary>

      <div className="guide-body">
        <div className="guide-wallet">
          <div className="spread">
            <div>
              <div className="tiny muted">A customer's wallet</div>
              <div className="guide-amount">{usd(total)}</div>
              <div className="tiny faint">≈ {naira(total * rate)}</div>
            </div>
            <span className="chip chip-green">Example</span>
          </div>
          <div className="guide-rows">
            {rows.map((row) => (
              <div className="guide-row" key={row.symbol}>
                <span className="guide-token">{row.symbol.replace(/^[$]/, "")[0]}</span>
                <span style={{ flex: 1 }}>
                  <strong>{row.amountText}</strong> {row.symbol}
                </span>
                <span className="tiny muted">{usd(row.usdValue)}</span>
              </div>
            ))}
          </div>
          <p className="tiny muted" style={{ margin: "10px 0 0" }}>
            Whatever is in the wallet, your price still shows in naira at checkout.
          </p>
        </div>

        <div className="guide-text">
          <h4>You need two things</h4>
          <ol>
            <li>
              <strong>A Solana wallet app.</strong> Phantom, Solflare or Backpack — free, on phone
              or browser.
            </li>
            <li>
              <strong>Your wallet address.</strong> It looks like a long string of letters. Paste
              it as your payout address above.
            </li>
          </ol>
          <p>
            USDC stays in that wallet until you decide to cash out. Keep the recovery phrase safe —
            nobody from NairaLink will ever ask for it.
          </p>

          {wallet ? (
            <div className="guide-sample">
              <div className="tiny" style={{ fontWeight: 650 }}>Sample address you can paste now</div>
              <div className="mono guide-address">{wallet.address}</div>
              <div className="tiny faint" style={{ marginTop: 6 }}>
                Randomly generated in your browser. Replace it with a wallet you control before you
                take a real payment.
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </details>
  );
}
