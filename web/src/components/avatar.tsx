import Image from "next/image";

const SIZES = { small: "size-9 text-sm", large: "size-20 text-3xl sm:size-28 sm:text-4xl" };

// Decorative: the player's name is always next to it, so screen readers skip it.
export function Avatar({ name, url, size = "small", className = "" }: { name: string; url: string | null; size?: keyof typeof SIZES; className?: string }) {
  const shape = `${SIZES[size]} max-w-none shrink-0 rounded-full bg-sunken ${className}`;
  if (!url) return <span aria-hidden className={`${shape} grid place-items-center font-bold text-muted`}>{name[0]}</span>;
  // Discord already sends a small picture, so Next.js does not need to resize it.
  return <Image src={url} alt="" width={128} height={128} unoptimized className={shape} />;
}
