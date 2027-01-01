import { createHash, timingSafeEqual } from "node:crypto";

const sha256 = (s: string) => createHash("sha256").update(s).digest();

// The bot and the website share STATS_KEY. The website sends it to read stats, and the bot sends it here.
// As in worker/src/stats.js, comparing hashes does not hint at how much of a guess was right.
export function isFromBot(request: Request): boolean {
  const key = process.env.STATS_KEY;
  const given = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1];
  return Boolean(key && given) && timingSafeEqual(sha256(given!), sha256(key!));
}
