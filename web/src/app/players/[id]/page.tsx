import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Avatar } from "@/components/avatar";
import { ChampionIcon } from "@/components/champion";
import { Change } from "@/components/change";
import { GameList } from "@/components/game-list";
import { Empty, SectionTitle } from "@/components/page-title";
import { RankChart } from "@/components/rank-chart";
import { Updated } from "@/components/updated";
import { getPlayer } from "@/lib/data";
import { formatDay } from "@/lib/format";
import { favorites, tierColor } from "@/lib/ladder";
import { winRate, type Game, type PlayerProfile } from "@/lib/players";
import { formatRank } from "@/lib/rank";

export const metadata: Metadata = { title: "Player" };

export default function PlayerPage({ params }: PageProps<"/players/[id]">) {
  return (
    <>
      <Suspense fallback={<p className="text-muted">Loading player…</p>}>
        {params.then(({ id }) => <Profile id={id} />)}
      </Suspense>
      <AutoRefresh />
    </>
  );
}

async function Profile({ id }: { id: string }) {
  const player = await getPlayer(id);
  if (!player) notFound();
  return (
    <div style={{ "--tier": tierColor(player.rank?.tier ?? null) } as React.CSSProperties}>
      <Summary player={player} />
      <div className="mt-3 flex justify-end px-2"><Updated at={player.at} /></div>
      {player.hidden ? (
        <div className="mt-8"><Empty>This member hides their results.</Empty></div>
      ) : (
        <>
          <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section>
              <SectionTitle>Rank history</SectionTitle>
              <History days={player.history} />
            </section>
            {player.games.length > 0 && <Recent games={player.games} />}
          </div>
          <section className="mt-10">
            <SectionTitle>Recent games</SectionTitle>
            {player.games.length ? <GameList games={player.games} /> : <Empty>No saved games yet.</Empty>}
          </section>
        </>
      )}
    </div>
  );
}

// The glass glows in the color of the player's tier.
function Summary({ player }: { player: PlayerProfile }) {
  const { avatar, rank, wins, losses, weekLp } = player;
  const [name, tag] = player.name.split("#");
  const rate = winRate(player);
  return (
    <header className="relative isolate overflow-hidden rounded-3xl glass p-5 sm:p-8">
      <span aria-hidden className="absolute -top-1/2 -left-20 -z-10 size-96 rounded-full bg-(--tier) opacity-30 blur-3xl" />
      <div className="flex items-center gap-4 sm:gap-7">
        <Avatar name={name} url={avatar} size="large" className="ring-4 ring-(--tier)" />
        <div className="min-w-0">
          <h1 className="text-lg font-semibold wrap-anywhere">{name} <span className="font-normal text-muted">#{tag}</span></h1>
          <p className="wide mt-1 text-4xl sm:text-6xl">{formatRank(rank)}</p>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-10 gap-y-4 sm:mt-8 sm:flex sm:flex-wrap">
        {rank && <Stat label="League points">{rank.lp}</Stat>}
        <Stat label="This week"><Change lp={weekLp} /></Stat>
        <Stat label="Win rate">{rate === null ? "–" : `${Math.round(rate * 100)}%`}</Stat>
        <Stat label="Season">{wins}W {losses}L</Stat>
      </dl>
    </header>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums">{children}</dd>
    </div>
  );
}

// How their saved games have gone, and what they played.
function Recent({ games }: { games: Game[] }) {
  const last = games.slice(0, 10);
  return (
    <section>
      <SectionTitle>Lately</SectionTitle>
      <div className="rounded-2xl glass p-5">
        <p><strong>{last.filter((g) => g.win).length} wins</strong> in the last {last.length === 1 ? "game" : `${last.length} games`}</p>
        {/* Newest on the right, the way time runs on the chart. */}
        <div aria-hidden className="mt-3 flex h-8 items-center gap-1">
          {last.toReversed().map((g) => (
            <span key={g.id} className={`h-1/2 flex-1 rounded-sm ${g.win ? "bg-win -translate-y-1/2" : "bg-loss translate-y-1/2"}`} />
          ))}
        </div>
        <h3 className="mt-6 text-sm text-muted">Most played</h3>
        <ul className="mt-3 space-y-3">
          {favorites(games).map((f) => (
            <li key={f.name} className="flex items-center gap-3">
              <ChampionIcon champion={f} />
              <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
              <span className="text-sm text-muted tabular-nums">{f.wins}W {f.games - f.wins}L</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function History({ days }: { days: PlayerProfile["history"] }) {
  if (days.length > 1) return <RankChart days={days} />;
  return <Empty>{days.length ? `The chart needs two days of ranks. The first was saved on ${formatDay(days[0].day)}.` : "No ranks saved yet."}</Empty>;
}
