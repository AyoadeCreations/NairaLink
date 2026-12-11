import { useState, type FormEvent } from "react";
import { ArrowRight, Loader2, Store, Wallet } from "lucide-react";
import type { MerchantView } from "../../shared/types";
import { api, ApiError } from "../lib/api";
import { DemoWalletGuide } from "./DemoWalletGuide";

export function MerchantSetup({
  demoWallet,
  onCreated,
  onDemo,
}: {
  demoWallet: string;
  onCreated: (merchant: MerchantView) => void;
  onDemo: () => void;
}) {
  const [name, setName] = useState("");
  const [payout, setPayout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Enter your business name.");
      return;
    }
    if (payout.trim().length < 32) {
      setError("Enter the Solana wallet where you want to receive USDC.");
      return;
    }
    setBusy(true);
    try {
      const merchant = await api.createMerchant({
        name: name.trim(),
        payoutWallet: payout.trim(),
      });
      onCreated(merchant);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not create this store.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page page-narrow">
      <div style={{ paddingTop: 34 }}>
        <span className="eyebrow"><span className="eyebrow-dot" /> Merchant setup</span>
        <h1 className="title" style={{ fontSize: "clamp(40px, 6vw, 60px)" }}>
          Start getting paid <em>in USDC.</em>
        </h1>
        <p className="lede">
          Your prices stay in naira. Customers pay with any Solana token. USDC lands directly in
          your wallet — no dollar account, no payout queue.
        </p>

        <div className="card">
          <form onSubmit={submit} className="stack">
            <div className="field">
              <label className="label" htmlFor="business-name">Business name</label>
              <input
                id="business-name"
                className="input"
                placeholder="Amara's Kitchen"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                autoFocus
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="payout-wallet">Payout wallet</label>
              <input
                id="payout-wallet"
                className="input input-mono"
                placeholder="Your Solana wallet address"
                value={payout}
                onChange={(event) => setPayout(event.target.value)}
                spellCheck={false}
                maxLength={44}
              />
              <div className="spread" style={{ gap: 8, flexWrap: "wrap" }}>
                <span className="tiny muted">USDC is sent straight here. Use a wallet you control.</span>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    setPayout(demoWallet);
                    setError(null);
                  }}
                >
                  Use demo payout wallet
                </button>
              </div>
            </div>

            {error ? <div className="alert alert-red" role="alert">{error}</div> : null}

            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : <Store size={16} />}
              {busy ? "Opening your store…" : "Open my store"}
              {!busy ? <ArrowRight size={15} /> : null}
            </button>
          </form>
        </div>

        <div className="onboard-demo">
          <div>
            <div style={{ fontWeight: 650 }}>Just here to judge?</div>
            <div className="small muted">
              Open the demo store. It has a seeded invoice, sample payments and a test checkout.
            </div>
          </div>
          <button className="btn btn-ghost" onClick={onDemo} type="button">
            Explore demo store
          </button>
        </div>

        <DemoWalletGuide rate={1354.47} />

        <div className="onboard-points">
          <div><Wallet size={16} /><span><strong>Non-custodial.</strong> Funds go directly to your payout wallet.</span></div>
          <div><Store size={16} /><span><strong>No app.</strong> Share a link or QR on WhatsApp.</span></div>
          <div><ShieldCheckIcon /><span><strong>Server-verified.</strong> Every payment is checked on Solana.</span></div>
        </div>

        <p className="tiny faint" style={{ marginTop: 18, lineHeight: 1.6 }}>
          This preview build stores merchant profiles on its own server without authentication.
          Use a demo payout address unless you are running the server yourself.
        </p>
      </div>
    </main>
  );
}

function ShieldCheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5l8-3 8 3z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
