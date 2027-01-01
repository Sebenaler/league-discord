import type { Champion, GameLine, Match, Player } from "./players";

type Person = Pick<Player, "id" | "name" | "avatar">;
export type Tally = { games: number; wins: number };

// What the bot sends. Change these together with worker/src/stats.js.
// As teammates they win together. Wins against each other are the first player's.
export type Duo = { players: [Person, Person]; together: Tally; against: Tally };
export type SharedGame = Match & { together: boolean; lines: [GameLine, GameLine] };
export type DuoProfile = {
  players: [Person & { hidden: boolean }, Person & { hidden: boolean }];
  together: Tally;
  against: Tally;
  best: (Tally & { champions: [Champion | null, Champion | null] })[];
  games: SharedGame[]; // newest first
};

// Fewer games than this cannot be ranked, so one lucky win is not the best duo. /duo uses the same number.
export const MIN_GAMES = 5;
export const isRanked = ({ together }: Duo) => together.games >= MIN_GAMES;
export const percentWon = ({ games, wins }: Tally) => Math.round((wins / games) * 100);

// Ranked pairs by win rate, then the rest by how close they are to being ranked.
export function bestDuos(duos: Duo[]): Duo[] {
  const rate = (d: Duo) => (isRanked(d) ? d.together.wins / d.together.games : -1);
  return duos.filter((d) => d.together.games).sort((a, b) => rate(b) - rate(a) || b.together.games - a.together.games);
}

// Most games against each other first, then the closest.
export function rivalries(duos: Duo[]): Duo[] {
  const gap = ({ against: { games, wins } }: Duo) => Math.abs(games - 2 * wins);
  return duos.filter((d) => d.against.games).sort((a, b) => b.against.games - a.against.games || gap(a) - gap(b));
}
