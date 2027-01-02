import Link from "next/link";
import { tierColor } from "@/lib/ladder";
import { teamOf, type LiveGame, type LivePlayer, type Side } from "@/lib/live";
import { shortName } from "@/lib/players";
import { formatRank } from "@/lib/rank";
import { championName, ChampionIcon } from "./champion";
import { LiveClock } from "./live-clock";

export function LiveGameCard({ game }: { game: LiveGame }) {
  return (
    <li className="overflow-hidden rounded-3xl glass">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-5 sm:px-7">
        <h2 className="text-xl font-bold">{game.queue}</h2>
        <p className="wide flex items-center gap-3 text-2xl">
          <span aria-hidden className="size-3 rounded-full bg-loss" />
          {game.startedAt ? <LiveClock startedAt={game.startedAt} /> : "Loading in"}
        </p>
      </div>
      <div className="grid sm:grid-cols-2">
        {(["blue", "red"] as const).map((side) => <Team key={side} game={game} side={side} />)}
      </div>
    </li>
  );
}

const SIDES = {
  blue: { name: "Blue side", className: "bg-win/10", heading: "text-win" },
  red: { name: "Red side", className: "bg-loss/10", heading: "text-loss" },
};

function Team({ game, side }: { game: LiveGame; side: Side }) {
  const bans = game.bans.filter((b) => b.side === side);
  const { name, className, heading } = SIDES[side];
  return (
    <section className={`min-w-0 p-5 sm:px-7 ${className}`}>
      <h3 className={`mb-3 font-semibold ${heading}`}>{name}</h3>
      <ul className="space-y-2">
        {teamOf(game, side).map((p, i) => <Seat key={i} player={p} />)}
      </ul>
      {bans.length > 0 && (
        <p className="mt-4 text-sm text-muted">Bans: {bans.map((b) => championName(b.champion)).join(", ")}</p>
      )}
    </section>
  );
}

function Seat({ player: { champion, member, name } }: { player: LivePlayer }) {
  const played = championName(champion);
  const who = member
    ? <Link href={`/players/${member.id}`} className="font-bold underline decoration-bill decoration-4 underline-offset-4 hover:decoration-foreground">{shortName(member)}</Link>
    : name;
  return (
    <li className="flex min-h-11 items-center gap-3">
      <ChampionIcon champion={champion} size="medium" />
      <span className="min-w-0 wrap-anywhere">
        {who ?? played}
        {who && (
          <span className="block text-sm text-muted">
            {played}{member && <> · <span className="font-semibold" style={{ color: tierColor(member.rank?.tier ?? null) }}>{formatRank(member.rank)}</span></>}
          </span>
        )}
      </span>
    </li>
  );
}
