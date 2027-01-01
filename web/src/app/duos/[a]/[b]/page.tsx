import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ChampionName } from "@/components/champion";
import { SharedGames } from "@/components/shared-games";
import { getDuo } from "@/lib/data";
import { percentWon, type DuoProfile } from "@/lib/duos";
import { shortName } from "@/lib/players";

export const metadata: Metadata = { title: "Duo" };

export default function DuoPage({ params }: PageProps<"/duos/[a]/[b]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading duo…</p>}>
      {params.then(({ a, b }) => <Profile a={a} b={b} />)}
    </Suspense>
  );
}

async function Profile({ a, b }: { a: string; b: string }) {
  const duo = await getDuo(a, b);
  if (!duo) notFound();
  return (
    <>
      <h1 className="flex flex-wrap items-center gap-x-4 gap-y-3 text-3xl font-bold">
        <PlayerLink player={duo.players[0]} />
        <span className="font-normal text-muted">and</span>
        <PlayerLink player={duo.players[1]} />
      </h1>
      <Details duo={duo} />
    </>
  );
}

function PlayerLink({ player }: { player: DuoProfile["players"][number] }) {
  return (
    <Link href={`/players/${player.id}`} className="flex items-center gap-3 hover:text-gold">
      <Avatar name={player.name} url={player.avatar} />
      {shortName(player)}
    </Link>
  );
}

function Details({ duo }: { duo: DuoProfile }) {
  const { players, together, against, best, games } = duo;
  const names: [string, string] = [shortName(players[0]), shortName(players[1])];
  const hiding = names.filter((_, i) => players[i].hidden);
  if (hiding.length) return <p className="mt-10">{hiding.join(" and ")} {hiding.length > 1 ? "hide" : "hides"} their results, so there is nothing to show here.</p>;
  if (!games.length) return <p className="mt-10 text-muted">No saved Solo/Duo games with both of them yet.</p>;
  return (
    <>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <Stat label="On the same team" value={together.games ? `${percentWon(together)}% won` : "–"}
          note={together.games ? `${together.wins}W ${together.games - together.wins}L` : "No games yet"} />
        <Stat label="Against each other" value={against.games ? `${against.wins} – ${against.games - against.wins}` : "–"}
          note={against.games ? `${names[0]} – ${names[1]}` : "No games yet"} />
      </dl>
      {best.length > 0 && (
        <>
          <h2 className="mt-10 mb-4 text-xl font-bold">Best champions together</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
            {best.map(({ champions, games, wins }, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <ChampionName champion={champions[0]} />
                <span className="text-muted">with</span>
                <ChampionName champion={champions[1]} />
                <span className="ml-auto">{wins}W {games - wins}L</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">{names[0]}&apos;s champion is first.</p>
        </>
      )}
      <h2 className="mt-10 mb-4 text-xl font-bold">Recent games</h2>
      <SharedGames games={games} names={names} />
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-bold">{value}</dd>
      <dd className="mt-1 text-sm text-muted">{note}</dd>
    </div>
  );
}
