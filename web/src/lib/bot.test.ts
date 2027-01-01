import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { askBot } from "./bot";

const fetch = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubEnv("BOT_URL", "https://bot.example");
  vi.stubEnv("STATS_KEY", "secret");
  vi.stubGlobal("fetch", fetch.mockReset());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("sends the key and returns the answer", async () => {
  fetch.mockResolvedValue(Response.json({ players: [] }));
  expect(await askBot("/api/players")).toEqual({ players: [] });
  const [url, init] = fetch.mock.calls[0];
  expect(String(url)).toBe("https://bot.example/api/players");
  expect(init.headers).toEqual({ Authorization: "Bearer secret" });
});

test("fails on an error from the bot, without mentioning the key", async () => {
  fetch.mockResolvedValue(Response.json({ error: "Wrong or missing key" }, { status: 401 }));
  await expect(askBot("/api/players")).rejects.toThrow(/^The bot returned 401 for \/api\/players$/);
});

test.each(["BOT_URL", "STATS_KEY"])("fails without asking if %s is not set", async (name) => {
  vi.stubEnv(name, "");
  await expect(askBot("/api/players")).rejects.toThrow("Set BOT_URL and STATS_KEY");
  expect(fetch).not.toHaveBeenCalled();
});
