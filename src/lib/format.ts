const nairaFormatter = new Intl.NumberFormat("en-NG", {
  maximumFractionDigits: 0,
});

const nairaDecimalFormatter = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function naira(value: number, decimals = false): string {
  const amount = (decimals ? nairaDecimalFormatter : nairaFormatter).format(
    Number.isFinite(value) ? value : 0
  );
  /* A hair space keeps the naira glyph from touching the first digit in the
     serif and Inter faces alike. */
  return `₦\u2009${amount}`;
}

export function usd(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "$0.00";
  return `$${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)}`;
}

export function tokenAmount(value: number | string, maxDecimals = 6): string {
  const number = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(number) || number === 0) return "0";
  if (number >= 1_000_000) {
    return new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(number);
  }
  if (number >= 1) {
    return new Intl.NumberFormat("en-NG", {
      maximumFractionDigits: Math.min(4, maxDecimals),
    }).format(number);
  }
  if (number >= 0.001) {
    return new Intl.NumberFormat("en-NG", { maximumFractionDigits: maxDecimals }).format(number);
  }
  return number.toPrecision(3);
}

export function compactUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
}

export function shortAddress(address: string, size = 4): string {
  if (!address) return "";
  if (address.length <= size * 2 + 1) return address;
  return `${address.slice(0, size)}…${address.slice(-size)}`;
}

export function timeAgo(input: number | string): string {
  const timestamp = typeof input === "string" ? Date.parse(input) : input;
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "just now";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function countdown(ms: number): string {
  const safe = Math.max(0, ms);
  const total = Math.ceil(safe / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function dateShort(input: string): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

export function dateTime(input: string): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function percent(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(decimals)}%`;
}

export function initial(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9 ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "N"
  );
}

export function solscanTx(signature: string): string {
  return `https://solscan.io/tx/${signature}`;
}

export function solscanAccount(address: string): string {
  return `https://solscan.io/account/${address}`;
}

export function stripDollar(symbol: string): string {
  return symbol.replace(/^\$/, "");
}
