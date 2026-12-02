"use client";

import { useState } from "react";
import { CATEGORIES, type MoneyResult } from "@/lib/money/types";
import { catColor, catLabel, usd } from "./format";

type Day = MoneyResult["spending"]["daily"][number];

/** Stacked daily spend bars, one stack per day, with a hover tooltip. */
export function DailyChart({ daily }: { daily: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...daily.map((d) => d.total), 0);
  if (max <= 0) return null;

  const H = 160;
  const n = daily.length;
  const gap = n > 40 ? 1 : 2;
  const fmtDay = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const active = hover == null ? null : daily[hover];

  return (
    <div className="relative">
      <div className="flex items-baseline justify-between text-xs text-muted">
        <span>Peak day {usd(max)}</span>
        <span className="h-4">
          {active && (
            <span className="text-foreground">
              {fmtDay(active.day)}: <strong>{usd(active.total)}</strong>
            </span>
          )}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${n * 10} ${H}`}
        preserveAspectRatio="none"
        className="mt-2 block h-40 w-full"
        role="img"
        aria-label="Spending per day"
        onMouseLeave={() => setHover(null)}
      >
        <line x1={0} x2={n * 10} y1={H - 0.5} y2={H - 0.5} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {daily.map((d, i) => {
          let y = H;
          const x = i * 10 + gap / 2;
          const w = 10 - gap;
          return (
            <g key={d.day} opacity={hover == null || hover === i ? 1 : 0.45}>
              {CATEGORIES.map((c) => {
                const v = d.byCategory[c.id] ?? 0;
                if (v <= 0) return null;
                const h = Math.max(1, (v / max) * (H - 4));
                y -= h;
                return <rect key={c.id} x={x} y={y} width={w} height={h} fill={catColor(c.id)} />;
              })}
              {/* Hit target: the full column, bigger than the mark. */}
              <rect x={i * 10} y={0} width={10} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{fmtDay(daily[0].day)}</span>
        <span>{fmtDay(daily[n - 1].day)}</span>
      </div>
      {active && active.total > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {CATEGORIES.filter((c) => (active.byCategory[c.id] ?? 0) > 0).map((c) => (
            <li key={c.id} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: catColor(c.id) }} />
              {catLabel(c.id)} {usd(active.byCategory[c.id] ?? 0)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
