import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, ExternalLink } from "lucide-react";
import type { InvoiceView } from "../../shared/types";
import { naira } from "../lib/format";
import { Sheet } from "./Modal";
import { NairaAmount } from "./NairaAmount";

export function ShareInvoiceSheet({
  invoice,
  merchantName,
  onClose,
}: {
  invoice: InvoiceView;
  merchantName: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = window.location.origin + "/pay/" + invoice.id;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Sheet
      title="Share this checkout"
      subtitle={merchantName + " · " + naira(invoice.amountNgn)}
      onClose={onClose}
    >
      <div className="qr-card">
        <div className="qr-frame">
          <QRCodeSVG value={url} size={144} bgColor="#fbf8f1" fgColor="#17211a" level="M" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="amount-serif" style={{ fontSize: 34 }}><NairaAmount value={invoice.amountNgn} /></div>
          <div className="small muted" style={{ marginBottom: 10 }}>{invoice.note}</div>
          <a
            className="btn btn-primary btn-sm"
            href={url}
            target="_blank"
            rel="noreferrer noopener"
          >
            Open checkout <ExternalLink size={13} />
          </a>
        </div>
      </div>

      <div className="field" style={{ marginTop: 16 }}>
        <label className="label" htmlFor="share-url">Payment link</label>
        <div className="copy-line">
          <input id="share-url" className="input input-mono" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          <button className="btn btn-ghost" type="button" onClick={() => void copy()}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <span className="tiny faint">
          Send it on WhatsApp or let your customer scan the QR. The checkout works on any phone.
        </span>
      </div>

      <div className="alert alert-amber" style={{ marginTop: 14 }}>
        {invoice.sandbox
          ? "This is a sandbox link. Live prices, simulated settlement — safe to share for a demo."
          : "The customer will see the naira amount and the exact token cost before signing."}
      </div>
    </Sheet>
  );
}
