"use client"; // needs state for the chosen sort

import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import { layoutLadder, tierColor, type Place, type Segment } from "@/lib/ladder";
import { shortName, sortPlayers, winRate, type Player, type SortKey } from "@/lib/players";
import { formatRank } from "@/lib/rank";
import { Avatar } from "./avatar";
import { Change } from "./change";
import { Updated } from "./updated";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "rank", label: "Rank" },
  { key: "winRate", label: "Win rate" },
  { key: "weekLp", label: "LP this week" },
];
const percent = (n: number) => `${n * 100}%`;
// The same columns for the scale and every row, so they line up. On phones the lane drops to its own line.
const GRID = "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 lg:grid-cols-[1.5rem_14rem_minmax(0,1fr)_5.5rem_4.5rem] lg:gap-x-6 lg:px-6";

export function Leaderboard({ players, me, updatedAt }: { players: Player[]; me: string; updatedAt: number }) {
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [reversed, setReversed] = useState(false);
  const { segments, places } = layoutLadder(players);
  const standing = new Map(sortPlayers(players, "rank").map((p, i) => [p.id, i + 1]));

  // A new order starts with the best. Choosing the same one again turns it round.
  function choose(key: SortKey) {
    const update = () => {
      setReversed(key === sortKey && !reversed);
      setSortKey(key);
    };
    // Slides the rows to their new places, in browsers that can.
    if (document.startViewTransition) {
      // A name of its own keeps the header above the rows while they move. Only for that long, because it stops the blur.
      const header = document.querySelector<HTMLElement>("body > header");
      header?.style.setProperty("view-transition-name", "header");
      document.startViewTransition(() => flushSync(update)).finished.finally(() => header?.style.removeProperty("view-transition-name"));
    }
    else update();
  }

  return (
    <section aria-label="Players">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="group" aria-label="Sort by" className="glass inline-flex rounded-full p-1">
          {SORTS.map(({ key, label }) => {
            const on = key === sortKey;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => choose(key)}
                className={`min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${on ? "bg-foreground text-background" : "text-muted hover:text-foreground"}`}
              >
                {label}{on && <><span aria-hidden> {reversed ? "↑" : "↓"}</span><span className="sr-only">, {reversed ? "lowest" : "highest"} first</span></>}
              </button>
            );
          })}
        </div>
        <Updated at={updatedAt} />
      </div>
      <div className="overflow-hidden rounded-2xl glass">
        {segments.length > 0 && <Scale segments={segments} />}
        <ol>
          {sortPlayers(players, sortKey, reversed).map((p) => (
            <Lane key={p.id} player={p} place={places.get(p.id)} segments={segments} standing={standing.get(p.id)!} mine={p.id === me} />
          ))}
        </ol>
      </div>
    </section>
  );
}

// Names the tiers above the lanes. Each row also says its rank in words, so screen readers skip this.
function Scale({ segments }: { segments: Segment[] }) {
  return (
    <div aria-hidden className={`${GRID} pt-4 text-sm font-semibold`}>
      <div className="col-span-full flex px-4 lg:col-span-1 lg:col-start-3">
        {segments.map(({ tier, label, width }) => (
          <span key={tier} className="truncate border-l-2 pl-2 leading-tight" style={{ width: percent(width), color: tierColor(tier), borderColor: tierColor(tier) }}>{label}</span>
        ))}
      </div>
      <span className="hidden text-right font-normal text-muted lg:block">Win rate</span>
      <span className="hidden text-right font-normal text-muted lg:block">This week</span>
    </div>
  );
}

function Lane({ player, place, segments, standing, mine }: { player: Player; place?: Place; segments: Segment[]; standing: number; mine: boolean }) {
  const { avatar, rank, wins, losses, weekLp } = player;
  const name = shortName(player);
  const rate = winRate(player);
  return (
    <li style={{ viewTransitionName: `lane-${player.id}` }} className={mine ? "bg-bill/15" : ""}>
      <Link href={`/players/${player.id}`} className={`${GRID} gap-y-3 py-4 transition-colors hover:bg-sunken/60`}>
        <span className="text-right font-semibold text-muted tabular-nums">{standing}</span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <strong className="truncate">{name}</strong>
            {mine && <span className="rounded-full bg-bill px-2 text-xs font-bold text-on-bill">You</span>}
          </span>
          <span className="block text-sm text-muted">
            <span className="font-semibold" style={{ color: tierColor(rank?.tier ?? null) }}>{formatRank(rank)}</span>{rank && ` · ${rank.lp} LP`}
          </span>
        </span>
        <span className="order-last col-span-full px-4 lg:order-none lg:col-span-1">
          {place && rank
            ? <Track place={place} segments={segments} color={tierColor(rank.tier)}><Avatar name={name} url={avatar} className="ring-3 ring-(--tier)" /></Track>
            : <span className="block h-9 text-sm leading-9 text-muted">Not on the ladder yet</span>}
        </span>
        <span className="text-right text-sm lg:contents">
          <span className="block lg:text-right lg:text-base">
            <span className="sr-only">Win rate </span>{rate === null ? "–" : `${Math.round(rate * 100)}%`}
            <span className="hidden text-sm text-muted tabular-nums lg:block">{wins}W {losses}L</span>
          </span>
          <span className="block font-semibold lg:text-right lg:text-base">
            <span className="sr-only">This week </span><Change lp={weekLp} />{weekLp !== null && <span className="font-normal text-muted lg:sr-only"> LP</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

// The player on the scale, with a trail back to where their week began.
function Track({ place: { at, from }, segments, color, children }: { place: Place; segments: Segment[]; color: string; children: React.ReactNode }) {
  return (
    <span aria-hidden className="relative block h-9" style={{ "--tier": color, "--from": percent(from) } as React.CSSProperties}>
      <span className="absolute -inset-x-4 top-1/2 flex h-2 -translate-y-1/2 overflow-hidden rounded-full bg-sunken px-4">
        {segments.map((s, i) => <span key={s.tier} className={i ? "border-l-2 border-background" : ""} style={{ width: percent(s.width) }} />)}
      </span>
      <span
        className={`absolute top-1/2 h-2 -translate-y-1/2 ${at >= from ? "bg-win" : "bg-loss"}`}
        style={{ left: percent(Math.min(at, from)), width: percent(Math.abs(at - from)) }}
      />
      <span className="absolute top-0 -translate-x-1/2 animate-climb" style={{ left: percent(at) }}>{children}</span>
    </span>
  );
}
