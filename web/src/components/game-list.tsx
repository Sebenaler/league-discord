import Link from "next/link";
import { ago, formatLength } from "@/lib/format";
import type { Game } from "@/lib/players";
import { ChampionName } from "./champion";
import { Change } from "./change";

const COLUMNS = ["Champion", "Result", "K / D / A", "CS", "Length", "LP", "Played"];

export function GameList({ games }: { games: Game[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-panel">
      <table className="w-full text-left whitespace-nowrap">
        <thead className="border-b border-line text-sm text-muted">
          <tr>{COLUMNS.map((name) => <th key={name} scope="col" className="px-4 py-3 font-medium">{name}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {games.map((g) => (
            <tr key={g.id}>
              <th scope="row" className="px-4 py-3 font-semibold"><Link href={`/games/${g.id}`} className="flex items-center gap-3 hover:text-gold">
                <ChampionName champion={g.champion} />
                {g.queue === "Ranked 5s" && <span className="text-sm font-normal text-muted">{g.queue}</span>}
              </Link></th>
              <td className={`px-4 py-3 ${g.win ? "text-win" : "text-loss"}`}>{g.win ? "Win" : "Loss"}</td>
              <td className="px-4 py-3">
                {g.kills} / {g.deaths} / {g.assists}
                {g.pentas > 0 && <span className="ml-2 text-sm text-gold">Pentakill</span>}
              </td>
              <td className="px-4 py-3">{g.cs}</td>
              <td className="px-4 py-3">{formatLength(g.seconds)}</td>
              <td className="px-4 py-3"><Change lp={g.lp} /></td>
              <td className="px-4 py-3 text-sm text-muted">{ago(g.endedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
