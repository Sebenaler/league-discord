import { expect, test } from "vitest";
import { ago, formatDay, formatLength } from "./format";

test("says how long ago something was", () => {
  const now = Date.UTC(2027, 0, 10);
  const minutes = (n: number) => ago(now - n * 60_000, now);
  expect([0, 1, 59, 60, 23 * 60, 24 * 60, 72 * 60].map(minutes)).toEqual([
    "this minute", "1 minute ago", "59 minutes ago", "1 hour ago", "23 hours ago", "yesterday", "3 days ago",
  ]);
  expect(ago(now + 5000, now)).toBe("this minute"); // clocks can differ a little
});

test("writes days and game lengths", () => {
  expect(formatDay("2027-01-01")).toBe("Jan 1, 2027");
  expect(formatLength(1805)).toBe("30:05");
});
