import { code128 } from "./code128";

/** Two dots of a receipt printer: the narrowest bar it prints whole. */
const MODULE_MM = 0.25;
const QUIET = 10;

/** ق-521 — the receipt's number, for the scanner; the number itself is written under it. */
export function Barcode({ text }: { text: string }) {
  const widths = code128(text);
  if (!widths.length) return null;
  let at = QUIET;
  const bars = widths.map((width, index) => {
    const bar = index % 2 === 0 ? `M${at} 0h${width}v1h-${width}z` : "";
    at += width;
    return bar;
  });
  const whole = at + QUIET;
  return (
    <svg
      viewBox={`0 0 ${whole} 1`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      data-barcode={text}
      style={{ width: `${whole * MODULE_MM}mm`, height: "11mm", maxWidth: "100%" }}
      className="mx-auto block"
    >
      <path d={bars.join("")} fill="currentColor" />
    </svg>
  );
}
