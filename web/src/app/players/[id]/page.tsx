import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { Change } from "@/components/change";
import { GameList } from "@/components/game-list";
import { RankChart } from "@/components/rank-chart";
import { getPlayer } from "@/lib/data";
import { formatDay } from "@/lib/format";
import { winRate, type PlayerProfile } from "@/lib/players";
import { formatRank } from "@/lib/rank";

export const metadata: Metadata = { title: "Player" };

export default function PlayerPage({ params }: PageProps<"/players/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading player…</p>}>
      {params.then(({ id }) => <Profile id={id} />)}
    </Suspense>
  );
}

async function Profile({ id }: { id: string }) {
  const player = await getPlayer(id);
  if (!player) notFound();
  return (
    <>
      <Summary player={player} />
      {player.hidden ? (
        <p className="mt-10">This member hides their results.</p>
      ) : (
        <>
          <h2 className="mt-10 mb-4 text-xl font-bold">Rank history</h2>
          <History days={player.history} />
          <h2 className="mt-10 mb-4 text-xl font-bold">Recent games</h2>
          {player.games.length ? <GameList games={player.games} /> : <p className="text-muted">No saved games yet.</p>}
        </>
      )}
    </>
  );
}

function Summary({ player }: { player: PlayerProfile }) {
  const { avatar, rank, wins, losses, weekLp } = player;
  const [name, tag] = player.name.split("#");
  const rate = winRate(player);
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} url={avatar} large />
      <div>
        <h1 className="text-3xl font-bold">{name} <span className="text-lg font-normal text-muted">#{tag}</span></h1>
        <p className="mt-1">
          {formatRank(rank)}{rank && `, ${rank.lp} LP`}
          {rate !== null && <span className="text-muted"> · {wins}W {losses}L · {Math.round(rate * 100)}% win rate</span>}
          {weekLp !== null && <span className="text-muted"> · <Change lp={weekLp} /> LP this week</span>}
        </p>
      </div>
    </div>
  );
}

function History({ days }: { days: PlayerProfile["history"] }) {
  if (days.length > 1) return <RankChart days={days} />;
  return (
    <p className="text-muted">
      {days.length ? `The chart needs two days of ranks. The first was saved on ${formatDay(days[0].day)}.` : "No ranks saved yet."}
    </p>
  );
}
