import { Suspense } from "react";
import { Leaderboard } from "@/components/leaderboard";
import { getPlayers } from "@/lib/data";

export default function HomePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Leaderboard</h1>
      <p className="mt-2 mb-6 text-muted">Ranked Solo/Duo, updated every few minutes.</p>
      <Suspense fallback={<p className="text-muted">Loading players…</p>}>
        <Players />
      </Suspense>
    </>
  );
}

// Separate from the page, so the heading can show while the session is checked.
async function Players() {
  const players = await getPlayers();
  if (!players.length) return <p>Nobody has linked an account yet. Type <code>/link</code> in Discord to be the first.</p>;
  return <Leaderboard players={players} />;
}
