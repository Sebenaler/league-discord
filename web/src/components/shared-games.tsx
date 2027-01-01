import Link from "next/link";
import type { SharedGame } from "@/lib/duos";
import { ago, formatLength } from "@/lib/format";
import type { GameLine } from "@/lib/players";
import { ChampionName } from "./champion";

export function SharedGames({ games, names }: { games: SharedGame[]; names: [string, string] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-panel">
      <table className="w-full text-left whitespace-nowrap">
        <thead className="border-b border-line text-sm text-muted">
          <tr>{["Result", ...names, "Length", "Played"].map((name, i) => <th key={i} scope="col" className="px-4 py-3 font-medium">{name}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {games.map((g) => (
            <tr key={g.id}>
              <th scope="row" className="px-4 py-3 font-semibold"><Link href={`/games/${g.id}`} className="hover:underline"><Result game={g} names={names} /></Link></th>
              {g.lines.map((line, i) => <td key={i} className="px-4 py-3"><Line line={line} /></td>)}
              <td className="px-4 py-3">{formatLength(g.seconds)}</td>
              <td className="px-4 py-3 text-sm text-muted">{ago(g.endedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Result({ game, names }: { game: SharedGame; names: [string, string] }) {
  const won = game.lines[0].win;
  if (!game.together) return <>{names[won ? 0 : 1]} won</>;
  return <span className={won ? "text-win" : "text-loss"}>{won ? "Won" : "Lost"} together</span>;
}

function Line({ line }: { line: GameLine }) {
  return (
    <span className="flex items-center gap-4">
      <ChampionName champion={line.champion} />
      <span className="text-sm text-muted">{line.kills} / {line.deaths} / {line.assists}</span>
    </span>
  );
}
