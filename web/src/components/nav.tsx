"use client"; // marks the page you are on

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Ladder", under: [] },
  { href: "/live", label: "Live", under: [] },
  { href: "/duos", label: "Duos", under: ["/duos/"] },
];

// A floating bar of glass: at the bottom of phones, where thumbs reach, and in the header on wider screens.
export function Nav({ me }: { me: React.ReactNode }) {
  const path = usePathname();
  if (path === "/sign-in") return null;
  return (
    <nav aria-label="Main" className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 rounded-full p-1.5 sm:static">
      <ul className="flex justify-around gap-1">
        {LINKS.map(({ href, label, under }) => (
          <li key={href}><NavLink href={href} on={path === href || under.some((u) => path.startsWith(u))}>{label}</NavLink></li>
        ))}
        {me}
      </ul>
    </nav>
  );
}

// Your own page. Separate, because the link needs to know who you are.
export function MyPage({ id }: { id: string }) {
  const href = `/players/${id}`;
  return <li><NavLink href={href} on={usePathname() === href}>My page</NavLink></li>;
}

function NavLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`grid min-h-11 place-items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${on ? "bg-bill text-on-bill" : "hover:bg-sunken"}`}
    >
      {children}
    </Link>
  );
}
