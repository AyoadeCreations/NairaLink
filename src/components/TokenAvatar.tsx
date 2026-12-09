import { useState } from "react";

const palette = ["#0b5b3c", "#8a4b1f", "#2a4d7a", "#7a2a55", "#4d5a16", "#6b3f8a"];

export function TokenAvatar({
  image,
  symbol,
  size = 38,
}: {
  image: string | null;
  symbol: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const letter = (symbol || "?").replace(/^\$/, "").slice(0, 1).toUpperCase();
  const color = palette[(symbol.charCodeAt(0) || 0) % palette.length];

  return (
    <span
      className="token-avatar"
      style={{ width: size, height: size, borderRadius: size * 0.32 }}
      aria-hidden="true"
    >
      {image && !failed ? (
        <img src={image} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span
          style={{
            width: "100%",
            height: "100%",
            display: "grid",
            placeItems: "center",
            background: color,
            color: "#fbf8f1",
          }}
        >
          {letter}
        </span>
      )}
    </span>
  );
}
