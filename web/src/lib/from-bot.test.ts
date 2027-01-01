import { afterEach, expect, test, vi } from "vitest";
import { isFromBot } from "./from-bot";

afterEach(() => vi.unstubAllEnvs());
const from = (value?: string) => isFromBot(new Request("https://x", { headers: value === undefined ? {} : { Authorization: value } }));

test("accepts only the shared key", () => {
  vi.stubEnv("STATS_KEY", "secret");
  expect(from("Bearer secret")).toBe(true);
  for (const bad of [undefined, "", "secret", "Bearer ", "Bearer wrong", "Bearer secretx"]) expect(from(bad)).toBe(false);
});

test("accepts nobody if the website has no key", () => {
  for (const none of [undefined, ""]) {
    vi.stubEnv("STATS_KEY", none);
    for (const guess of [undefined, "Bearer ", "Bearer undefined"]) expect(from(guess)).toBe(false);
  }
});
