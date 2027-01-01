import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveGameCard } from "@/components/live-game-card";
import { getLiveGames } from "@/lib/data";

export const metadata: Metadata = { title: "Live games" };

export default function LivePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Live games</h1>
      <p className="mt-2 mb-10 text-muted">Who is playing right now. This page updates itself every minute.</p>
      <Suspense fallback={<p className="text-muted">Looking for games…</p>}>
        <Games />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

async function Games() {
  const { games, complete } = await getLiveGames();
  return (
    <>
      {games.length > 0 && <ul className="space-y-6">{games.map((g) => <LiveGameCard key={g.id} game={g} />)}</ul>}
      {games.length === 0 && complete && <p className="text-muted">Nobody is in a game right now.</p>}
      {!complete && (
        <p className={`text-muted ${games.length ? "mt-6 text-sm" : ""}`}>
          Riot did not answer for everyone, so {games.length ? "some games may be missing" : "live games are unavailable right now"}.
        </p>
      )}
      <p className="mt-6 text-sm text-muted">Members who hide their results are not named here.</p>
    </>
  );
}
