import "server-only"; // importing this from a client component fails the build
import { cacheLife } from "next/cache";
import { askBot, BotError } from "./bot";
import type { Duo, DuoProfile } from "./duos";
import type { LiveGames } from "./live";
import type { GameDetails, Player, PlayerProfile } from "./players";
import { requireMember } from "./session";

// Stats, and when the site got them from the bot, in milliseconds.
type Dated<T> = T & { at: number };

export async function getPlayers(): Promise<Dated<{ players: Player[] }>> {
  await requireMember();
  return loadPlayers();
}

// Returns null if nobody with this Discord ID has linked an account.
export async function getPlayer(id: string): Promise<Dated<PlayerProfile> | null> {
  await requireMember();
  return isId(id) ? loadPlayer(id) : null;
}

// Returns null for a match that was not saved, or that only hidden members played in.
export async function getGame(id: string): Promise<GameDetails | null> {
  await requireMember();
  return /^\w{1,30}$/.test(id) ? loadGame(id) : null;
}

// Not cached here. The bot already shares one answer for a minute, and a second wait would make it older.
export async function getLiveGames(): Promise<LiveGames> {
  await requireMember();
  return askBot<LiveGames>("/api/live");
}

export async function getDuos(): Promise<Duo[]> {
  await requireMember();
  return loadDuos();
}

// Returns null unless both are different members who have linked an account.
export async function getDuo(a: string, b: string): Promise<DuoProfile | null> {
  await requireMember();
  return isId(a) && isId(b) ? loadDuo(a, b) : null;
}

// IDs come from the address bar, so check them before asking the bot.
const isId = (id: string) => /^\d{1,20}$/.test(id);

// Everyone sees the same stats, so one answer is shared. The functions below are not exported,
// because they do not check who is asking.

// In seconds. After a minute, a visit still gets the saved answer, but a new one is fetched for the next.
// After five, the visit waits for a new one, so nobody who unlinks is shown for longer than that.
const FRESH = { stale: 30, revalidate: 60, expire: 300 };

async function loadPlayers(): Promise<Dated<{ players: Player[] }>> {
  "use cache";
  cacheLife(FRESH);
  const { players } = await askBot<{ players: Player[] }>("/api/players");
  return { players, at: Date.now() };
}

// Saved separately for each id.
async function loadPlayer(id: string): Promise<Dated<PlayerProfile> | null> {
  "use cache";
  cacheLife(FRESH);
  const player = await askBot<PlayerProfile>(`/api/players/${id}`).catch(nullIfMissing);
  return player && { ...player, at: Date.now() };
}

async function loadGame(id: string): Promise<GameDetails | null> {
  "use cache";
  cacheLife(FRESH);
  return askBot<GameDetails>(`/api/games/${id}`).catch(nullIfMissing);
}

async function loadDuos(): Promise<Duo[]> {
  "use cache";
  cacheLife(FRESH);
  const { duos } = await askBot<{ duos: Duo[] }>("/api/duos");
  return duos;
}

async function loadDuo(a: string, b: string): Promise<DuoProfile | null> {
  "use cache";
  cacheLife(FRESH);
  return askBot<DuoProfile>(`/api/duos/${a}/${b}`).catch(nullIfMissing);
}

function nullIfMissing(e: unknown) {
  if (e instanceof BotError && e.status === 404) return null;
  throw e;
}
