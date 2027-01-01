import "server-only"; // importing this from a client component fails the build
import { cacheLife } from "next/cache";
import { askBot } from "./bot";
import type { Player } from "./players";
import { requireMember } from "./session";

export async function getPlayers(): Promise<Player[]> {
  await requireMember();
  return loadPlayers();
}

// Everyone sees the same players, so one answer is shared. Not exported, because it does not check who is asking.
async function loadPlayers(): Promise<Player[]> {
  "use cache";
  // In seconds. After a minute, a visit still gets the saved answer, but a new one is fetched for the next.
  // After five, the visit waits for a new one, so nobody who unlinks is shown for longer than that.
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const { players } = await askBot<{ players: Player[] }>("/api/players");
  return players;
}
