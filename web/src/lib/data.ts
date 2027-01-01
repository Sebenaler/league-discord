import "server-only"; // importing this from a client component fails the build
import { cacheLife } from "next/cache";
import { askBot, BotError } from "./bot";
import type { Player, PlayerProfile } from "./players";
import { requireMember } from "./session";

export async function getPlayers(): Promise<Player[]> {
  await requireMember();
  return loadPlayers();
}

// Returns null if nobody with this Discord ID has linked an account.
export async function getPlayer(id: string): Promise<PlayerProfile | null> {
  await requireMember();
  return /^\d{1,20}$/.test(id) ? loadPlayer(id) : null;
}

// Everyone sees the same stats, so one answer is shared. The functions below are not exported,
// because they do not check who is asking.

// In seconds. After a minute, a visit still gets the saved answer, but a new one is fetched for the next.
// After five, the visit waits for a new one, so nobody who unlinks is shown for longer than that.
const FRESH = { stale: 30, revalidate: 60, expire: 300 };

async function loadPlayers(): Promise<Player[]> {
  "use cache";
  cacheLife(FRESH);
  const { players } = await askBot<{ players: Player[] }>("/api/players");
  return players;
}

// Saved separately for each id.
async function loadPlayer(id: string): Promise<PlayerProfile | null> {
  "use cache";
  cacheLife(FRESH);
  try {
    return await askBot<PlayerProfile>(`/api/players/${id}`);
  } catch (e) {
    if (e instanceof BotError && e.status === 404) return null;
    throw e;
  }
}
