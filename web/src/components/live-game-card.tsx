import Image from "next/image";
import Link from "next/link";
import { teamOf, type LiveGame, type LivePlayer, type Side } from "@/lib/live";
import { shortName } from "@/lib/players";
import { formatRank } from "@/lib/rank";
import { LiveClock } from "./live-clock";

export function LiveGameCard({ game }: { game: LiveGame }) {
  return (
    <li className="rounded-lg border border-line bg-panel p-4">
      <h2 className="flex flex-wrap items-baseline justify-between gap-x-4 text-xl font-bold">
        {game.queue}
        <span className="text-base font-normal text-muted">
          {game.startedAt ? <LiveClock startedAt={game.startedAt} /> : "Loading in"}
        </span>
      </h2>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        {(["blue", "red"] as const).map((side) => <Team key={side} game={game} side={side} />)}
      </div>
    </li>
  );
}

function Team({ game, side }: { game: LiveGame; side: Side }) {
  const bans = game.bans.filter((b) => b.side === side);
  return (
    <section className="min-w-0">
      <h3 className="mb-2 text-sm text-muted">{side === "blue" ? "Blue" : "Red"} side</h3>
      <ul className="space-y-2">
        {teamOf(game, side).map((p, i) => <Seat key={i} player={p} />)}
      </ul>
      {bans.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Bans: {bans.map((b) => b.champion?.name ?? "New champion").join(", ")}
        </p>
      )}
    </section>
  );
}

function Seat({ player: { champion, member, name } }: { player: LivePlayer }) {
  const played = champion?.name ?? "New champion";
  const who = member
    ? <Link href={`/players/${member.id}`} className="font-semibold text-gold hover:underline">{shortName(member)}</Link>
    : name;
  return (
    <li className="flex min-h-11 items-center gap-3">
      {champion
        ? <Image src={champion.image} alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded" />
        : <span aria-hidden className="size-10 shrink-0 rounded bg-line" />}
      <span className="min-w-0 wrap-anywhere">
        {who ?? played}
        {who && <span className="block text-sm text-muted">{played}{member && ` · ${formatRank(member.rank)}`}</span>}
      </span>
    </li>
  );
}
