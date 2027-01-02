import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ChampionName } from "@/components/champion";
import { Empty, SectionTitle } from "@/components/page-title";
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
      <h1 className="wide flex flex-wrap items-center gap-x-5 gap-y-3 text-3xl sm:text-5xl">
        <PlayerLink player={duo.players[0]} />
        <span className="text-xl font-normal text-muted">and</span>
        <PlayerLink player={duo.players[1]} />
      </h1>
      <Details duo={duo} />
    </>
  );
}

function PlayerLink({ player }: { player: DuoProfile["players"][number] }) {
  return (
    <Link href={`/players/${player.id}`} className="flex items-center gap-3 underline decoration-transparent decoration-4 underline-offset-8 transition-colors hover:decoration-bill">
      <Avatar name={player.name} url={player.avatar} />
      {shortName(player)}
    </Link>
  );
}

function Details({ duo }: { duo: DuoProfile }) {
  const { players, together, against, best, games } = duo;
  const names: [string, string] = [shortName(players[0]), shortName(players[1])];
  const hiding = names.filter((_, i) => players[i].hidden);
  if (hiding.length) return <div className="mt-8"><Empty>{hiding.join(" and ")} {hiding.length > 1 ? "hide" : "hides"} their results, so there is nothing to show here.</Empty></div>;
  if (!games.length) return <div className="mt-8"><Empty>No saved Solo/Duo games with both of them yet.</Empty></div>;
  return (
    <>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <Stat label="On the same team" value={together.games ? `${percentWon(together)}% won` : "–"}
          note={together.games ? `${together.wins}W ${together.games - together.wins}L` : "No games yet"} />
        <Stat label="Against each other" value={against.games ? `${against.wins} – ${against.games - against.wins}` : "–"}
          note={against.games ? `${names[0]} – ${names[1]}` : "No games yet"} />
      </dl>
      {best.length > 0 && (
        <section className="mt-12">
          <SectionTitle>Best champions together</SectionTitle>
          <ul className="grid gap-2 md:grid-cols-2">
            {best.map(({ champions, games, wins }, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-panel px-4 py-3">
                <ChampionName champion={champions[0]} />
                <span className="text-muted">with</span>
                <ChampionName champion={champions[1]} />
                <span className="ml-auto">{wins}W {games - wins}L</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">{names[0]}&apos;s champion is first.</p>
        </section>
      )}
      <section className="mt-12">
        <SectionTitle>Recent games</SectionTitle>
        <SharedGames games={games} names={names} />
      </section>
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl glass p-6">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="wide mt-2 text-4xl">{value}</dd>
      <dd className="mt-2 text-sm text-muted">{note}</dd>
    </div>
  );
}
