import type { Champion, Player } from "./players";

// What the bot sends. Change it together with worker/src/live.js.
export type Side = "blue" | "red";
export type LivePlayer = {
  side: Side;
  champion: Champion | null; // null if too new for the bot to know
  member: Pick<Player, "id" | "name" | "avatar" | "rank"> | null;
  name: string | null; // the Riot ID of someone else, only in Ranked 5s
};
export type LiveGame = {
  id: string;
  queue: string;
  startedAt: number | null; // milliseconds, or null while loading
  bans: { side: Side; champion: Champion | null }[];
  players: LivePlayer[];
};
export type LiveGames = {
  games: LiveGame[];
  complete: boolean; // false if Riot did not answer for everyone
};

// Members first. Riot's order means nothing, so the rest stay as they are.
export const teamOf = (game: LiveGame, side: Side) => game.players
  .filter((p) => p.side === side)
  .toSorted((a, b) => Number(!a.member) - Number(!b.member));
