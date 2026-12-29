"use client";

import { useState } from "react";
import { formatTaka, toBnDigits } from "@/lib/money.js";

function buildSmoothPath(pts) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export default function ExecutiveDashboardCharts({ monthlySeries = [] }) {
  const [activeIdx, setActiveIdx] = useState(Math.max(0, monthlySeries.length - 1));

  const W = 680;
  const H = 220;
  const padL = 22;
  const padR = 22;
  const padT = 28;
  const padB = 30;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const maxVal = Math.max(
    10000,
    ...monthlySeries.map((m) => Math.max(Number(m.revenue) || 0, Number(m.expense) || 0))
  );

  const count = Math.max(1, monthlySeries.length);
  const revPts = monthlySeries.map((m, i) => ({
    x: padL + (count === 1 ? chartW / 2 : (i * chartW) / (count - 1)),
    y: padT + chartH - ((Number(m.revenue) || 0) / maxVal) * chartH,
  }));
  const expPts = monthlySeries.map((m, i) => ({
    x: padL + (count === 1 ? chartW / 2 : (i * chartW) / (count - 1)),
    y: padT + chartH - ((Number(m.expense) || 0) / maxVal) * chartH,
  }));

  const revLine = buildSmoothPath(revPts);
  const expLine = buildSmoothPath(expPts);
  const baselineY = padT + chartH;
  const revArea =
    revPts.length > 1
      ? `${revLine} L ${revPts[revPts.length - 1].x} ${baselineY} L ${revPts[0].x} ${baselineY} Z`
      : "";

  const active = monthlySeries[activeIdx] || monthlySeries[monthlySeries.length - 1];
  const activePt = revPts[activeIdx] || revPts[revPts.length - 1];

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-900">মাসিক আয় বনাম খরচ</h2>
        <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            আয় (Revenue)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            খরচ (Expenses)
          </span>
        </div>
      </div>

      <div className="relative mt-4 flex-1">
        {/* ফ্লোটিং টুলটিপ কার্ড (ইমেজ ১-এর মতো) */}
        {active ? (
          <div className="mb-2 inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs shadow-md shadow-slate-900/5 sm:absolute sm:right-3 sm:top-0 sm:z-10 sm:mb-0">
            <span className="font-extrabold text-slate-900">{active.label}:</span>
            <span className="font-mono font-bold text-teal-700">আয় {formatTaka(active.revenue)}</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono font-semibold text-slate-600">খরচ {formatTaka(active.expense)}</span>
          </div>
        ) : null}

        <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full overflow-visible">
          <defs>
            <linearGradient id="tealAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0d9488" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0d9488" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* গ্রিড লাইন */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + chartH * t;
            return (
              <line
                key={t}
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
            );
          })}

          {/* টিল এরিয়া ফিল ও স্মুথ কার্ভ */}
          {revArea ? <path d={revArea} fill="url(#tealAreaGrad)" /> : null}
          {expLine ? (
            <path
              d={expLine}
              fill="none"
              stroke="#64748b"
              strokeWidth="2"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
          ) : null}
          {revLine ? (
            <path
              d={revLine}
              fill="none"
              stroke="#0d9488"
              strokeWidth="2.75"
              strokeLinecap="round"
            />
          ) : null}

          {/* ইন্টারেক্টিভ হোভার কলাম ও ডট */}
          {monthlySeries.map((m, i) => {
            const rp = revPts[i];
            const ep = expPts[i];
            const isSel = i === activeIdx;
            return (
              <g
                key={m.key}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(i)}
              >
                <rect
                  x={rp.x - 36}
                  y={padT}
                  width="72"
                  height={chartH + 24}
                  fill="transparent"
                />
                {isSel ? (
                  <line
                    x1={rp.x}
                    y1={padT}
                    x2={rp.x}
                    y2={baselineY}
                    stroke="#cbd5e1"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                ) : null}
                <circle
                  cx={ep.x}
                  cy={ep.y}
                  r={isSel ? 4.5 : 2.5}
                  fill={isSel ? "#475569" : "#94a3b8"}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <circle
                  cx={rp.x}
                  cy={rp.y}
                  r={isSel ? 5.5 : 3}
                  fill="#0d9488"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={rp.x}
                  y={H - 6}
                  textAnchor="middle"
                  className={`text-[11px] font-semibold ${
                    isSel ? "fill-slate-900" : "fill-slate-400"
                  }`}
                >
                  {m.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
