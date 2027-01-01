import Image from "next/image";

// Decorative: the player's name is always next to it, so screen readers skip it.
export function Avatar({ name, url, large = false }: { name: string; url: string | null; large?: boolean }) {
  const shape = `${large ? "size-16 text-2xl" : "size-8 text-sm"} max-w-none shrink-0 rounded-full bg-line`;
  if (!url) return <span aria-hidden className={`${shape} grid place-items-center text-muted`}>{name[0]}</span>;
  // Discord already sends a small picture, so Next.js does not need to resize it.
  return <Image src={url} alt="" width={64} height={64} unoptimized className={shape} />;
}
