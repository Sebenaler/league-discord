import { Suspense } from "react";
import { Leaderboard } from "@/components/leaderboard";
import { getPlayers } from "@/lib/data";

export default function HomePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Leaderboard</h1>
      <p className="mt-2 mb-6 text-muted">Ranked Solo/Duo. These are sample players until the bot is connected.</p>
      <Suspense fallback={<p className="text-muted">Loading players…</p>}>
        <Players />
      </Suspense>
    </>
  );
}

// Separate from the page, so the heading can show while the session is checked.
async function Players() {
  return <Leaderboard players={await getPlayers()} />;
}
