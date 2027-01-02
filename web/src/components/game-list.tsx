import Link from "next/link";
import { ago, formatLength } from "@/lib/format";
import { kdaRatio } from "@/lib/ladder";
import type { Game } from "@/lib/players";
import { championName, ChampionIcon } from "./champion";
import { Change } from "./change";

export function GameList({ games }: { games: Game[] }) {
  return (
    <ul className="space-y-2">
      {games.map((g) => (
        <li key={g.id}>
          <Link href={`/games/${g.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 rounded-xl bg-panel px-4 py-3 transition-colors hover:bg-sunken md:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_4rem]">
            <ChampionIcon champion={g.champion} size="medium" />
            <span className="min-w-0">
              <strong className="block truncate">{championName(g.champion)}</strong>
              <span className="text-sm text-muted">
                <span className={`font-semibold ${g.win ? "text-win" : "text-loss"}`}>{g.win ? "Win" : "Loss"}</span> · {ago(g.endedAt)}
                {g.queue === "Ranked 5s" && ` · ${g.queue}`}
              </span>
            </span>
            <span className="text-right md:text-left">
              <span className="block font-semibold tabular-nums">{g.kills} / {g.deaths} / {g.assists}</span>
              <span className="text-sm text-muted">
                {g.pentas > 0 ? <strong className="text-foreground">Pentakill</strong> : `${kdaRatio(g) ?? "Perfect"} KDA`}
                {g.lp !== null && <span className="md:hidden"> · <Change lp={g.lp} /> LP</span>}
              </span>
            </span>
            <span className="hidden text-sm text-muted md:block">{g.cs} CS<span className="block">{formatLength(g.seconds)}</span></span>
            <span className="hidden text-right font-semibold md:block"><Change lp={g.lp} />{g.lp !== null && <span className="text-sm font-normal text-muted"> LP</span>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
