import { Check, ExternalLink, Printer, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import type { InvoiceView, PaymentView } from "../../shared/types";
import { dateTime, naira, solscanTx, tokenAmount, usd } from "../lib/format";

export function ReceiptCard({
  payment,
  invoice,
  onReset,
  resetting,
}: {
  payment: PaymentView;
  invoice: InvoiceView;
  onReset?: () => void;
  resetting?: boolean;
}) {
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="success-wrap">
        <div className="success-mark">
          <Check size={36} strokeWidth={3} />
        </div>
        <h2 className="section-title" style={{ margin: "4px 0 6px", fontSize: 32 }}>
          Payment complete.
        </h2>
        <p className="muted small" style={{ margin: 0 }}>
          {invoice.merchant.name} received {usd(Number(payment.usdcAmount))} USDC.
        </p>
        {payment.sandbox ? (
          <p className="tiny" style={{ color: "var(--amber)", marginTop: 10 }}>
            Sandbox receipt · no funds moved
          </p>
        ) : null}
      </div>

      <div style={{ padding: "4px 22px 20px" }}>
        <div style={{ borderTop: "1px dashed var(--line-strong)", paddingTop: 16 }}>
          <Row label="Amount paid" value={naira(payment.ngnAmount)} strong />
          <Row
            label="Paid with"
            value={`${tokenAmount(payment.tokenAmount, 6)} ${payment.tokenSymbol}`}
          />
          <Row label="Rate at payment" value={`₦${payment.rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })} / $1`} />
          <Row label="Merchant received" value={`${usd(Number(payment.usdcAmount))} USDC`} />
          <Row label="When" value={dateTime(payment.createdAt)} />
          <Row label="Reference" value={payment.id} mono />
          {!payment.sandbox ? (
            <div className="spread" style={{ paddingTop: 12 }}>
              <span className="small muted">Transaction</span>
              <a
                className="small mono"
                href={solscanTx(payment.signature)}
                target="_blank"
                rel="noreferrer noopener"
                style={{ color: "var(--green)", display: "inline-flex", gap: 5, alignItems: "center" }}
              >
                {payment.signature.slice(0, 8)}…{payment.signature.slice(-8)}
                <ExternalLink size={12} />
              </a>
            </div>
          ) : null}
        </div>

        <div className="stack" style={{ marginTop: 20, gap: 10 }}>
          {!payment.sandbox ? (
            <a className="btn btn-primary btn-block" href={solscanTx(payment.signature)} target="_blank" rel="noreferrer noopener">
              View on Solscan <ExternalLink size={15} />
            </a>
          ) : onReset ? (
            <button className="btn btn-primary btn-block" onClick={onReset} disabled={resetting} type="button">
              {resetting ? "Resetting…" : "Run the sandbox again"}
              {!resetting ? <RotateCcw size={15} /> : null}
            </button>
          ) : null}
          <button className="btn btn-ghost btn-block" onClick={() => window.print()} type="button">
            <Printer size={15} /> Save this receipt
          </button>
          <Link className="btn btn-ghost btn-block" to="/dashboard">
            Create your own checkout link
          </Link>
        </div>

        <p className="tiny faint" style={{ textAlign: "center", margin: "16px 0 0" }}>
          {payment.sandbox
            ? "This is a simulated settlement. NairaLink never holds customer funds."
            : "USDC settled directly to the merchant wallet. NairaLink never holds funds."}
        </p>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
  mono,
}: {
  label: string;
  value: string;
  strong?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="spread" style={{ padding: "7px 0" }}>
      <span className="small muted">{label}</span>
      <span
        className={mono ? "small mono" : "small"}
        style={{ fontWeight: strong ? 700 : 600, textAlign: "right" }}
      >
        {value}
      </span>
    </div>
  );
}
