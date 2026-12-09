import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  dismissable = true,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  dismissable?: boolean;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissable) onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [dismissable, onClose]);

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => dismissable && onClose()}
    >
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <div className="spread" style={{ marginBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 650, fontSize: 18 }}>{title}</div>
            {subtitle ? <div className="small muted">{subtitle}</div> : null}
          </div>
          {dismissable ? (
            <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}

export function AttributionBadge() {
  return (
    <a
      className="tiny faint"
      href="https://www.coingecko.com"
      target="_blank"
      rel="noreferrer noopener"
      title="CoinGecko API — attribution required by the CoinGecko attribution guide"
    >
      Market data by CoinGecko
    </a>
  );
}
