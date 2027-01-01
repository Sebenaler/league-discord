import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ChampionName } from "@/components/champion";
import { Change } from "@/components/change";
import { Comments } from "@/components/comments";
import { Reactions } from "@/components/reactions";
import { getGame } from "@/lib/data";
import { ago, formatLength } from "@/lib/format";
import { shortName, type GameDetails } from "@/lib/players";

export const metadata: Metadata = { title: "Game" };

export default function GamePage({ params }: PageProps<"/games/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading game…</p>}>
      {params.then(({ id }) => <Game id={id} />)}
    </Suspense>
  );
}

async function Game({ id }: { id: string }) {
  const game = await getGame(id);
  if (!game) notFound();
  const sides = (["blue", "red"] as const)
    .map((side) => ({ side, players: game.players.filter((p) => p.side === side) }))
    .filter(({ players }) => players.length);
  return (
    <>
      <h1 className="text-3xl font-bold">{title(game)}</h1>
      <p className="mt-2 text-muted">Ranked Solo/Duo · {formatLength(game.seconds)} · {ago(game.endedAt)}</p>
      <Reactions gameId={game.id} />
      {sides.map(({ side, players }) => (
        <section key={side}>
          <h2 className="mt-10 mb-4 text-xl font-bold">
            {side === "blue" ? "Blue" : "Red"} side <Result win={players[0].win} />
          </h2>
          <ul className="space-y-4">
            {players.map((p) => <PlayerCard key={p.id} player={p} minutes={game.seconds / 60} />)}
          </ul>
        </section>
      ))}
      <p className="mt-6 text-sm text-muted">Only members who have linked their account and show their results are listed.</p>
      <Comments gameId={game.id} />
    </>
  );
}

// "Baron Snacks won", "Baron Snacks and Mid Or Feed lost", or "Friends on opposite teams".
function title({ players }: GameDetails) {
  const { win } = players[0];
  if (players.some((p) => p.win !== win)) return "Friends on opposite teams";
  return `${new Intl.ListFormat("en").format(players.map(shortName))} ${win ? "won" : "lost"}`;
}

function Result({ win }: { win: boolean }) {
  return <span className={`ml-1 text-base ${win ? "text-win" : "text-loss"}`}>{win ? "Won" : "Lost"}</span>;
}

function PlayerCard({ player: p, minutes }: { player: GameDetails["players"][number]; minutes: number }) {
  return (
    <li className="rounded-lg border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Link href={`/players/${p.id}`} className="flex items-center gap-3 font-semibold hover:text-gold">
          <Avatar name={p.name} url={p.avatar} />
          {shortName(p)}
        </Link>
        <ChampionName champion={p.champion} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="K / D / A">{p.kills} / {p.deaths} / {p.assists}</Stat>
        <Stat label="CS">{p.cs} <span className="text-sm text-muted">{(p.cs / minutes).toFixed(1)} per min</span></Stat>
        <Stat label="Vision score">{p.vision}</Stat>
        <Stat label="LP"><Change lp={p.lp} /></Stat>
      </dl>
      {p.pentas > 0 && <p className="mt-4 text-gold">{p.pentas > 1 ? `${p.pentas} pentakills!` : "Pentakill!"}</p>}
    </li>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
