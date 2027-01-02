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
      <h1 className="wide max-w-4xl text-4xl sm:text-5xl">{title(game)}</h1>
      <p className="mt-3 text-muted">{game.queue} · {formatLength(game.seconds)} · {ago(game.endedAt)}</p>
      <Reactions gameId={game.id} />
      {/* Opposite teams face each other on wide screens. */}
      <div className={`mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-4 ${sides.length > 1 ? "lg:grid-cols-[repeat(2,minmax(0,1fr))]" : ""}`}>
        {sides.map(({ side, players }) => (
          <section key={side} className={`rounded-3xl p-4 sm:p-6 ${side === "blue" ? "bg-win/10" : "bg-loss/10"}`}>
            <h2 className="mb-4 flex items-baseline justify-between text-xl font-bold">
              {side === "blue" ? "Blue" : "Red"} side <Result win={players[0].win} />
            </h2>
            <ul className="space-y-3">
              {players.map((p) => <PlayerCard key={p.id} player={p} minutes={game.seconds / 60} />)}
            </ul>
          </section>
        ))}
      </div>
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
  return <span className={`text-base ${win ? "text-win" : "text-loss"}`}>{win ? "Won" : "Lost"}</span>;
}

function PlayerCard({ player: p, minutes }: { player: GameDetails["players"][number]; minutes: number }) {
  return (
    <li className="rounded-2xl glass p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Link href={`/players/${p.id}`} className="flex items-center gap-3 font-semibold underline decoration-transparent decoration-2 underline-offset-4 transition-colors hover:decoration-foreground">
          <Avatar name={p.name} url={p.avatar} />
          {shortName(p)}
        </Link>
        <ChampionName champion={p.champion} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="K / D / A">{p.kills} / {p.deaths} / {p.assists}</Stat>
        <Stat label="CS">{p.cs} <span className="text-sm font-normal text-muted">{(p.cs / minutes).toFixed(1)}/min</span></Stat>
        <Stat label="Vision score">{p.vision}</Stat>
        <Stat label="LP"><Change lp={p.lp} /></Stat>
      </dl>
      {p.pentas > 0 && <p className="mt-4 inline-block rounded-full bg-bill px-4 py-1 font-semibold text-on-bill">{p.pentas > 1 ? `${p.pentas} pentakills!` : "Pentakill!"}</p>}
    </li>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
