import { AlertTriangle, Check, Clock, HelpCircle, Minus } from "lucide-react";
import type { QuoteCheck, QuoteCheckStatus } from "../../shared/types";

const icon = (status: QuoteCheckStatus) => {
  if (status === "good") return <Check size={13} strokeWidth={3} />;
  if (status === "warn") return <AlertTriangle size={12} strokeWidth={3} />;
  if (status === "bad") return <Minus size={13} strokeWidth={3} />;
  return <HelpCircle size={12} strokeWidth={3} />;
};

export function CheckDot({ status }: { status: QuoteCheckStatus | "pending" }) {
  if (status === "pending") {
    return (
      <span className="check-dot unknown">
        <Clock size={11} strokeWidth={3} />
      </span>
    );
  }
  return <span className={`check-dot ${status}`}>{icon(status)}</span>;
}

export function CheckList({ checks }: { checks: QuoteCheck[] }) {
  return (
    <div>
      {checks.map((entry) => (
        <div key={entry.id} className="check-row">
          <CheckDot status={entry.status} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 14.5 }}>{entry.label}</div>
            <div className="small muted">{entry.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function VerdictPill({ verdict }: { verdict: "go" | "caution" | "blocked" }) {
  if (verdict === "go") return <span className="chip chip-green">Safe to pay</span>;
  if (verdict === "caution") return <span className="chip chip-amber">Pay, but know this</span>;
  return <span className="chip chip-red">Can't pay with this</span>;
}
