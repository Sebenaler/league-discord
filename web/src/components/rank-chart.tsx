"use client"; // follows the pointer and arrow keys

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDay } from "@/lib/format";
import { layoutChart, type Day } from "@/lib/history";
import { formatRank } from "@/lib/rank";

const percent = (n: number) => `${n * 100}%`;
const rankText = ({ rank }: Day) => `${formatRank(rank)}, ${rank.lp} LP`;

export function RankChart({ days }: { days: Day[] }) {
  const [active, setActive] = useState<number | null>(null);
  const { points, lines, ticks } = layoutChart(days);
  const last = points.length - 1;
  const shown = active === null ? null : points[active];

  // Picks the closest day, so nobody has to hit a thin line.
  function follow(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    setActive(points.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(points[best].x - x) ? i : best), 0));
  }

  function step(e: KeyboardEvent) {
    const from = active ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault(); // these keys would scroll the page
    setActive(Math.min(last, Math.max(0, to)));
  }

  return (
    <div className="rounded-lg border border-line bg-panel p-4">
      <div className="relative ml-20 h-56">
        {ticks.map(({ y, label }) => (
          <div key={label} className="absolute inset-x-0 border-t border-line" style={{ top: percent(y) }}>
            <span className="absolute right-full mr-3 -translate-y-1/2 text-xs whitespace-nowrap text-muted">{label}</span>
          </div>
        ))}
        {/* Stretched to fit, which would distort text and dots, so those are HTML. */}
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
          {lines.map((line) => (
            <polyline key={line[0].day.day} points={line.map((p) => `${p.x},${p.y}`).join(" ")} fill="none"
              className="stroke-gold" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {/* A day with a gap on both sides has no line, so it gets a dot. */}
        {lines.filter((line) => line.length === 1).map(([p]) => <Dot key={p.day.day} x={p.x} y={p.y} />)}
        <Dot x={points[last].x} y={points[last].y} />
        {shown && (
          <>
            <div className="absolute inset-y-0 border-l border-muted" style={{ left: percent(shown.x) }} />
            <Dot x={shown.x} y={shown.y} />
            <div
              className="pointer-events-none absolute -top-2 z-10 rounded-md border border-line bg-background px-3 py-2 text-sm whitespace-nowrap"
              // Slides from left-aligned to right-aligned, so it never leaves the chart.
              style={{ left: percent(shown.x), transform: `translateX(${percent(-shown.x)})` }}
            >
              <strong>{rankText(shown.day)}</strong>
              <div className="text-muted">{formatDay(shown.day.day)} · {shown.day.wins}W {shown.day.losses}L</div>
            </div>
          </>
        )}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Day"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active ?? last}
          aria-valuetext={`${formatDay(points[active ?? last].day.day)}: ${rankText(points[active ?? last].day)}`}
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((i) => i ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={step}
          className="absolute -inset-2 touch-pan-y"
        />
      </div>
      <div className="mt-3 ml-20 flex justify-between text-xs text-muted">
        <span>{formatDay(days[0].day)}</span>
        <span>{formatDay(days[last].day)}</span>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted hover:text-foreground">Show as a table</summary>
        <div className="mt-3 max-h-64 overflow-y-auto">
          <table className="w-full text-left">
            <thead className="text-muted">
              <tr><th scope="col" className="py-1 font-medium">Day</th><th scope="col" className="font-medium">Rank</th><th scope="col" className="font-medium">Season</th></tr>
            </thead>
            <tbody>
              {days.toReversed().map((d) => (
                <tr key={d.day}><th scope="row" className="py-1 font-normal">{formatDay(d.day)}</th><td>{rankText(d)}</td><td>{d.wins}W {d.losses}L</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Dot({ x, y }: { x: number; y: number }) {
  return <span className="absolute size-2.5 -translate-1/2 rounded-full bg-gold ring-2 ring-panel" style={{ left: percent(x), top: percent(y) }} />;
}
