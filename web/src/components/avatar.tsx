import Image from "next/image";

// Decorative: the player's name is always next to it, so screen readers skip it.
export function Avatar({ name, url }: { name: string; url: string | null }) {
  const shape = "size-8 shrink-0 rounded-full bg-line";
  if (!url) return <span aria-hidden className={`${shape} grid place-items-center text-sm text-muted`}>{name[0]}</span>;
  // Discord already sends a small picture, so Next.js does not need to resize it.
  return <Image src={url} alt="" width={32} height={32} unoptimized className={shape} />;
}
