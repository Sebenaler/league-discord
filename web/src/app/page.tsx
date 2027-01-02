import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Leaderboard } from "@/components/leaderboard";
import { LiveStrip } from "@/components/live-strip";
import { Empty, PageTitle } from "@/components/page-title";
import { getPlayers } from "@/lib/data";
import { requireMember } from "@/lib/session";

export default function HomePage() {
  return (
    <>
      <PageTitle note="Everyone's Solo/Duo rank on one scale. The blue or red trail shows how far someone has climbed or fallen this week.">The ladder</PageTitle>
      <Suspense><LiveStrip /></Suspense>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl glass"><span className="sr-only">Loading players…</span></div>}>
        <Players />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

// Separate from the page, so the heading can show while the session is checked.
async function Players() {
  const [{ players, at }, me] = await Promise.all([getPlayers(), requireMember()]);
  if (!players.length) return <Empty>Nobody has linked an account yet. Type <code>/link</code> in Discord to be the first.</Empty>;
  return <Leaderboard players={players} me={me.id} updatedAt={at} />;
}
