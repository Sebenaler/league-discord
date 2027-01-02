import Image from "next/image";
import type { Champion } from "@/lib/players";

const SIZES = { small: "size-8 rounded-md", medium: "size-11 rounded-lg" };

// Decorative: the champion's name is always next to it.
export function ChampionIcon({ champion, size = "small" }: { champion: Champion | null; size?: keyof typeof SIZES }) {
  const shape = `${SIZES[size]} max-w-none shrink-0 bg-sunken`;
  return champion
    ? <Image src={champion.image} alt="" width={48} height={48} unoptimized className={shape} />
    : <span aria-hidden className={shape} />;
}

export const championName = (champion: Champion | null) => champion?.name ?? "New champion";

export function ChampionName({ champion }: { champion: Champion | null }) {
  return (
    <span className="flex items-center gap-3">
      <ChampionIcon champion={champion} />
      {championName(champion)}
    </span>
  );
}
