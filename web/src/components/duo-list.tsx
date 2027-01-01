import Link from "next/link";
import { isRanked, MIN_GAMES, percentWon, type Duo } from "@/lib/duos";
import { shortName } from "@/lib/players";
import { Avatar } from "./avatar";

// kind picks which half of each record to show.
export function DuoList({ duos, kind }: { duos: Duo[]; kind: "together" | "against" }) {
  return (
    <ol className="divide-y divide-line rounded-lg border border-line bg-panel">
      {duos.map((duo) => {
        const [a, b] = duo.players;
        return (
          <li key={`${a.id}-${b.id}`}>
            <Link href={`/duos/${a.id}/${b.id}`} className="flex items-center gap-4 px-4 py-3 hover:text-gold">
              <span className="flex -space-x-2">
                <Avatar name={a.name} url={a.avatar} />
                <Avatar name={b.name} url={b.avatar} />
              </span>
              <span className="flex flex-1 flex-col justify-between gap-x-4 sm:flex-row sm:items-center">
                <span className="font-semibold">{shortName(a)} {kind === "together" ? "and" : "vs"} {shortName(b)}</span>
                {kind === "together" ? <Together duo={duo} /> : <Against duo={duo} />}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function Together({ duo }: { duo: Duo }) {
  const { games, wins } = duo.together;
  const record = <span className="text-sm text-muted">{wins}W {games - wins}L</span>;
  if (!isRanked(duo)) return <span className="text-sm text-muted">{games} of {MIN_GAMES} games to be ranked · {record}</span>;
  return <span>{percentWon(duo.together)}% {record}</span>;
}

function Against({ duo }: { duo: Duo }) {
  const { games, wins } = duo.against;
  return <span><span className="sr-only">Score: </span>{wins} – {games - wins}</span>;
}
