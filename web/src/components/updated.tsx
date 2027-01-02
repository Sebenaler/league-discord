"use client";

import { useSyncExternalStore } from "react";
import { sinceUpdate } from "@/lib/format";

const everySecond = (tick: () => void) => {
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 1000) * 1000;

// Counts from when the site last got these stats from the bot. As in live-clock.tsx, only the browser
// knows the time, so the space is kept until it does.
export function Updated({ at }: { at: number }) {
  const time = useSyncExternalStore(everySecond, now, () => null);
  return <p className="min-h-5 text-sm text-muted">{time !== null && `Updated ${sinceUpdate(at, time)}`}</p>;
}
