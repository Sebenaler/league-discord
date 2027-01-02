import { expect, test } from "vitest";
import { ago, formatDay, formatLength, sinceUpdate } from "./format";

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

test("says how long ago an update was, in steps of ten seconds", () => {
  const at = (seconds: number) => sinceUpdate(0, seconds * 1000);
  expect([-3, 0, 9].map(at)).toEqual(["just now", "just now", "just now"]);
  expect([10, 29, 59].map(at)).toEqual(["10 seconds ago", "20 seconds ago", "50 seconds ago"]);
  expect([60, 150].map(at)).toEqual(["1 minute ago", "2 minutes ago"]);
});
