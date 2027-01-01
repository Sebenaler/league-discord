import Image from "next/image";
import type { Champion } from "@/lib/players";

export function ChampionName({ champion }: { champion: Champion | null }) {
  return (
    <span className="flex items-center gap-3">
      {/* max-w-none: otherwise a table column leaves no room for the picture. */}
      {champion && <Image src={champion.image} alt="" width={32} height={32} unoptimized className="size-8 max-w-none shrink-0 rounded" />}
      {champion?.name ?? "New champion"}
    </span>
  );
}
