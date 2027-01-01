"use client"; // needs state for the chosen sort

import Link from "next/link";
import { useState } from "react";
import { sortPlayers, winRate, type Player, type SortKey } from "@/lib/players";
import { formatRank } from "@/lib/rank";
import { Avatar } from "./avatar";
import { Change } from "./change";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "rank", label: "Rank" },
  { key: "winRate", label: "Win rate" },
  { key: "weekLp", label: "LP this week" },
];

export function Leaderboard({ players }: { players: Player[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [reversed, setReversed] = useState(false);

  // A new column starts with the best. Choosing the same one again turns it round.
  function choose(key: SortKey) {
    setReversed(key === sortKey && !reversed);
    setSortKey(key);
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-panel">
      <table className="w-full text-left whitespace-nowrap">
        <caption className="sr-only">Players. Column buttons sort them, and pressing one again reverses the order.</caption>
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Player</th>
            {COLUMNS.map(({ key, label }) => (
              <th key={key} scope="col" aria-sort={key !== sortKey ? undefined : reversed ? "ascending" : "descending"} className="px-4 py-3 font-medium">
                <button
                  type="button"
                  onClick={() => choose(key)}
                  className={`cursor-pointer hover:text-foreground ${key === sortKey ? "text-gold" : ""}`}
                >
                  {label} <span aria-hidden className={key === sortKey ? "" : "invisible"}>{key === sortKey && reversed ? "▲" : "▼"}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sortPlayers(players, sortKey, reversed).map((player) => (
            <PlayerRow key={player.id} player={player} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayerRow({ player }: { player: Player }) {
  const { avatar, rank, wins, losses, weekLp } = player;
  const [name, tag] = player.name.split("#");
  const rate = winRate(player);
  return (
    <tr>
      <th scope="row" className="px-4 py-3 font-semibold">
        <Link href={`/players/${player.id}`} className="flex items-center gap-3 hover:text-gold">
          <Avatar name={name} url={avatar} />
          <span>{name} <span className="text-sm font-normal text-muted">#{tag}</span></span>
        </Link>
      </th>
      <td className="px-4 py-3">
        {formatRank(rank)} {rank && <span className="text-sm text-muted">{rank.lp} LP</span>}
      </td>
      <td className="px-4 py-3">
        {rate === null ? "–" : `${Math.round(rate * 100)}%`}{" "}
        {rate !== null && <span className="text-sm text-muted">{wins}W {losses}L</span>}
      </td>
      <td className="px-4 py-3"><Change lp={weekLp} /></td>
    </tr>
  );
}
