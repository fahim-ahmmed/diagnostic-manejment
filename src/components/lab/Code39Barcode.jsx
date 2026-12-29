import { code39Bars, code39Valid } from "@/lib/lab/barcode.js";

// Code 39 বারকোড SVG (সার্ভার ও ক্লায়েন্ট দুই জায়গাতেই চলে)
export default function Code39Barcode({ value, height = 36, unit = 1.4 }) {
  if (!code39Valid(value)) return <span className="font-mono text-xs">{value}</span>;
  const { bars, width } = code39Bars(value);
  return (
    <svg
      role="img"
      aria-label={`বারকোড ${value}`}
      viewBox={`0 0 ${width} ${height}`}
      width={width * unit}
      height={height}
      style={{ maxWidth: "100%" }}
      shapeRendering="crispEdges"
    >
      <rect width={width} height={height} fill="#fff" />
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.width} height={height} fill="#000" />
      ))}
    </svg>
  );
}
