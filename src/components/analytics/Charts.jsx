// সার্ভারে রেন্ডার হওয়া সাধারণ SVG চার্ট (কোনো লাইব্রেরি/ক্লায়েন্ট JS লাগে না)।
import { formatBDT, toBnDigits } from "@/lib/money.js";

const W = 640;
const H = 220;
const PAD = { l: 8, r: 8, t: 12, b: 28 };

function shortDate(d) {
  return toBnDigits(d.slice(8) + "/" + d.slice(5, 7));
}

/** দৈনিক বার চার্ট: data = [{ date, value }], money=true হলে টুলটিপে টাকা */
export function BarSeries({ data, money = false, label }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const bw = innerW / Math.max(1, data.length);
  const step = Math.max(1, Math.ceil(data.length / 8));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
      <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="currentColor" opacity="0.25" />
      {data.map((d, i) => {
        const h = Math.round((Math.max(0, d.value) / max) * innerH);
        const x = PAD.l + i * bw;
        return (
          <g key={d.date}>
            <rect x={x + bw * 0.12} y={H - PAD.b - h} width={Math.max(1, bw * 0.76)} height={h} rx="2" className="fill-primary">
              <title>{`${d.date}: ${money ? formatBDT(d.value) : toBnDigits(d.value)}`}</title>
            </rect>
            {i % step === 0 ? (
              <text x={x + bw / 2} y={H - 10} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">{shortDate(d.date)}</text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** দুই সিরিজের স্ট্যাকড বার (নতুন/পুরনো) */
export function StackedBars({ data, aKey, bKey, aLabel, bLabel, label }) {
  const max = Math.max(1, ...data.map((d) => d[aKey] + d[bKey]));
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const bw = innerW / Math.max(1, data.length);
  const step = Math.max(1, Math.ceil(data.length / 8));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full">
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="currentColor" opacity="0.25" />
        {data.map((d, i) => {
          const ha = Math.round((d[aKey] / max) * innerH);
          const hb = Math.round((d[bKey] / max) * innerH);
          const x = PAD.l + i * bw + bw * 0.12;
          const w = Math.max(1, bw * 0.76);
          return (
            <g key={d.date}>
              <rect x={x} y={H - PAD.b - hb} width={w} height={hb} className="fill-default-400">
                <title>{`${d.date} ${bLabel}: ${toBnDigits(d[bKey])}`}</title>
              </rect>
              <rect x={x} y={H - PAD.b - hb - ha} width={w} height={ha} className="fill-primary">
                <title>{`${d.date} ${aLabel}: ${toBnDigits(d[aKey])}`}</title>
              </rect>
              {i % step === 0 ? (
                <text x={x + w / 2} y={H - 10} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">{shortDate(d.date)}</text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 flex gap-4 text-xs text-default-600">
        <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-primary" />{aLabel}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-default-400" />{bLabel}</span>
      </p>
    </div>
  );
}

/** আড়াআড়ি বার তালিকা: rows = [{ name, value, text }] */
export function HBars({ rows, empty = "তথ্য নেই" }) {
  if (!rows.length) return <p className="text-sm text-default-500">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="truncate">{r.name}</span>
            <span className="whitespace-nowrap text-default-600">{r.text}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-default-100">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(2, Math.round((Math.max(0, r.value) / max) * 100))}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
