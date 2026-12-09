import { naira } from "../lib/format";

/** Renders a naira amount with the symbol isolated so the serif glyph cannot
 *  overhang the first digit (Instrument Serif ships a very wide ₦). */
export function NairaAmount({
  value,
  decimals = false,
}: {
  value: number;
  decimals?: boolean;
}) {
  const text = naira(value, decimals);
  return (
    <span className="naira-amount">
      <span className="naira-mark">₦</span>
      {text.replace(/^₦\s*/, "")}
    </span>
  );
}
