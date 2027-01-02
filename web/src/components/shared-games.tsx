import Link from "next/link";
import type { SharedGame } from "@/lib/duos";
import { ago, formatLength } from "@/lib/format";
import type { GameLine } from "@/lib/players";
import { championName, ChampionIcon } from "./champion";

export function SharedGames({ games, names }: { games: SharedGame[]; names: [string, string] }) {
  return (
    <ul className="space-y-2">
      {games.map((g) => (
        <li key={g.id}>
          <Link href={`/games/${g.id}`} className="grid gap-x-6 gap-y-3 rounded-xl bg-panel px-4 py-3 transition-colors hover:bg-sunken sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
            <span>
              <strong className="block"><Result game={g} names={names} /></strong>
              <span className="text-sm text-muted">{ago(g.endedAt)} · {formatLength(g.seconds)}</span>
            </span>
            {g.lines.map((line, i) => <Line key={i} line={line} name={names[i]} />)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Result({ game, names }: { game: SharedGame; names: [string, string] }) {
  const won = game.lines[0].win;
  if (!game.together) return <>{names[won ? 0 : 1]} won</>;
  return <span className={won ? "text-win" : "text-loss"}>{won ? "Won" : "Lost"} together</span>;
}

function Line({ line, name }: { line: GameLine; name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <ChampionIcon champion={line.champion} />
      <span className="min-w-0 text-sm">
        <span className="block truncate"><strong>{name}</strong> <span className="text-muted">as {championName(line.champion)}</span></span>
        <span className="text-muted tabular-nums">{line.kills} / {line.deaths} / {line.assists}</span>
      </span>
    </span>
  );
}
