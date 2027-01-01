export class BotError extends Error {
  constructor(readonly status: number, path: string) {
    super(`The bot returned ${status} for ${path}`);
  }
}

// Asks the bot's stats API. worker/src/stats.js decides what it shares.
// Runs only on the server, because the key must never reach a browser.
export async function askBot<T>(path: string): Promise<T> {
  const { BOT_URL, STATS_KEY } = process.env;
  if (!BOT_URL || !STATS_KEY) throw new Error("Set BOT_URL and STATS_KEY. See web/README.md.");
  const res = await fetch(new URL(path, BOT_URL), {
    headers: { Authorization: `Bearer ${STATS_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new BotError(res.status, path);
  return res.json();
}
