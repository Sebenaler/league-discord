const UNITS = [["day", 86_400_000], ["hour", 3_600_000], ["minute", 60_000]] as const;
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// Like "3 hours ago". The server does not know the reader's time zone, and this does not need it.
export function ago(then: number, now = Date.now()): string {
  const [unit, size] = UNITS.find(([, ms]) => now - then >= ms) ?? UNITS[UNITS.length - 1];
  return relative.format(-Math.floor(Math.max(0, now - then) / size), unit);
}

const dayFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// "2027-01-01" becomes "Jan 1, 2027".
export const formatDay = (day: string) => dayFormat.format(new Date(day));

// Seconds as "30:05".
export const formatLength = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
