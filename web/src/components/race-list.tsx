import Link from "next/link";
import { shortName, type Player } from "@/lib/players";
import { raceNews, TOO_FAR, type Race } from "@/lib/races";
import { formatRank } from "@/lib/rank";
import { tierColor } from "@/lib/ladder";
import { Avatar } from "./avatar";

// Members who are close on the ladder. The leader's bar is full, and the chaser's shows how near they are.
export function RaceList({ races }: { races: Race[] }) {
  return (
    <ol className="space-y-2">
      {races.map((race) => {
        const { leader, chaser, gap } = race;
        const news = raceNews(race, shortName(leader), shortName(chaser));
        return (
          <li key={`${leader.id}-${chaser.id}`} className="rounded-2xl glass p-4">
            <div className="space-y-3">
              <Racer player={leader} at={1} />
              <Racer player={chaser} at={Math.max(0.05, 1 - gap / TOO_FAR)} />
            </div>
            <p className="mt-3 text-sm text-muted">
              <strong className="text-foreground">{gap ? `${shortName(leader)} leads by ${gap} LP.` : "Dead even."}</strong> {news}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function Racer({ player, at }: { player: Player; at: number }) {
  const { id, name, avatar, rank } = player;
  return (
    <Link href={`/players/${id}`} className="group flex items-center gap-4">
      <Avatar name={name} url={avatar} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-4">
          <strong className="min-w-0 leading-snug wrap-anywhere group-hover:underline">{shortName(player)}</strong>
          <span className="shrink-0 text-sm text-muted tabular-nums">{formatRank(rank)}{rank && ` · ${rank.lp} LP`}</span>
        </span>
        <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-sunken">
          <span className="block h-full rounded-full" style={{ width: `${at * 100}%`, background: tierColor(rank?.tier ?? null) }} />
        </span>
      </span>
    </Link>
  );
}
