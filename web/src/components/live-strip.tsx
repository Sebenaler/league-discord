import Link from "next/link";
import { BotError } from "@/lib/bot";
import { getLiveGames } from "@/lib/data";
import { shortName } from "@/lib/players";
import { championName, ChampionIcon } from "./champion";
import { LiveClock } from "./live-clock";

// Who is playing right now, above the ladder. Shows nothing when nobody is.
export async function LiveStrip() {
  const live = await getLiveGames().catch((e) => {
    // The ladder is still worth showing without this. Anything else, such as a redirect to sign in, goes on.
    if (e instanceof BotError || e?.name === "TimeoutError") return null;
    throw e;
  });
  if (!live?.games.length) return null;
  return (
    <ul aria-label="Live now" className="mb-8 flex flex-wrap gap-3">
      {live.games.map((game) => (
        <li key={game.id}>
          <Link href="/live" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl glass px-4 py-3 transition-colors hover:bg-sunken">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden className="size-2.5 rounded-full bg-loss" />
              Live <span className="font-normal text-muted">{game.startedAt ? <LiveClock startedAt={game.startedAt} /> : "Loading in"}</span>
            </span>
            {game.players.flatMap(({ member, champion }) => (member ? [(
              <span key={member.id} className="flex items-center gap-2">
                <ChampionIcon champion={champion} />
                <span className="text-sm"><strong>{shortName(member)}</strong> <span className="text-muted">as {championName(champion)}</span></span>
              </span>
            )] : []))}
          </Link>
        </li>
      ))}
    </ul>
  );
}
