import Link from "next/link";
import { isRanked, MIN_GAMES, percentWon, type Duo } from "@/lib/duos";
import { shortName } from "@/lib/players";
import { Avatar } from "./avatar";

// Pairs who win together. The bar fills with their win rate, or with progress towards being ranked.
export function DuoList({ duos }: { duos: Duo[] }) {
  return (
    <ol className="space-y-2">
      {duos.map((duo) => {
        const { together } = duo;
        const ranked = isRanked(duo);
        return (
          <Pair key={key(duo)} duo={duo}>
            <span className="flex items-baseline justify-between gap-4">
              <strong className="min-w-0 leading-snug wrap-anywhere">{names(duo).join(" and ")}</strong>
              <span className={`shrink-0 tabular-nums ${ranked ? "text-xl font-bold" : "text-sm text-muted"}`}>{ranked ? `${percentWon(together)}%` : `${together.games} of ${MIN_GAMES} games`}</span>
            </span>
            <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-sunken">
              <span className={`block h-full ${ranked ? "bg-win" : "bg-muted"}`} style={{ width: `${ranked ? percentWon(together) : (together.games / MIN_GAMES) * 100}%` }} />
            </span>
            <span className="mt-2 block text-sm text-muted">{together.wins}W {together.games - together.wins}L{!ranked && ", not ranked yet"}</span>
          </Pair>
        );
      })}
    </ol>
  );
}

// Pairs who meet on opposite teams. The bar is split by who has won more.
export function RivalList({ duos }: { duos: Duo[] }) {
  return (
    <ol className="space-y-2">
      {duos.map((duo) => {
        const { games, wins } = duo.against;
        const [a, b] = names(duo);
        return (
          <Pair key={key(duo)} duo={duo}>
            <span className="flex items-baseline justify-between gap-4">
              <strong className="min-w-0 leading-snug wrap-anywhere">{a} <span className="font-normal text-muted">vs</span> {b}</strong>
              <span className="shrink-0 text-xl font-bold tabular-nums"><span className="sr-only">Score: </span>{wins} – {games - wins}</span>
            </span>
            <span aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-sunken">
              <span className="bg-foreground" style={{ width: `${(wins / games) * 100}%` }} />
              <span className="flex-1 bg-line" />
            </span>
          </Pair>
        );
      })}
    </ol>
  );
}

const key = ({ players: [a, b] }: Duo) => `${a.id}-${b.id}`;
const names = ({ players: [a, b] }: Duo) => [shortName(a), shortName(b)];

function Pair({ duo: { players: [a, b] }, children }: { duo: Duo; children: React.ReactNode }) {
  return (
    <li>
      <Link href={`/duos/${a.id}/${b.id}`} className="flex items-center gap-4 rounded-2xl glass p-4 transition-colors hover:bg-sunken/60">
        <span className="flex -space-x-3">
          <Avatar name={a.name} url={a.avatar} className="ring-2 ring-background" />
          <Avatar name={b.name} url={b.avatar} className="ring-2 ring-background" />
        </span>
        <span className="min-w-0 flex-1">{children}</span>
      </Link>
    </li>
  );
}
