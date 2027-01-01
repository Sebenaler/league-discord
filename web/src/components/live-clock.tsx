"use client";

import { useSyncExternalStore } from "react";
import { formatLength } from "@/lib/format";

const everySecond = (tick: () => void) => {
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 1000);

// Counts up in the browser. The server sends no time, because it would be old by the time it arrives
// and React would complain that the two do not match.
export function LiveClock({ startedAt }: { startedAt: number }) {
  const seconds = useSyncExternalStore(everySecond, now, () => null);
  return <span className="tabular-nums">{seconds === null ? "–:––" : formatLength(Math.max(0, seconds - Math.floor(startedAt / 1000)))}</span>;
}
