import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { MemberMenu } from "@/components/member-menu";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "League Companion", template: "%s · League Companion" },
  description: "Ranked stats for our League of Legends Discord server",
  robots: { index: false }, // private to the server, so keep it out of search engines
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="mx-auto flex min-h-full max-w-4xl flex-col px-4">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-6">
          <nav className="flex items-baseline gap-6">
            <Link href="/" className="font-semibold text-gold">League Companion</Link>
            <Link href="/duos" className="text-sm hover:text-gold">Duos</Link>
            <Link href="/live" className="text-sm hover:text-gold">Live</Link>
          </nav>
          <Suspense>
            <MemberMenu />
          </Suspense>
        </header>
        <main className="flex-1 py-6">{children}</main>
        <footer className="py-6 text-xs text-muted">
          League Companion isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views or opinions of Riot
          Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all
          associated properties are trademarks or registered trademarks of Riot Games, Inc.
        </footer>
      </body>
    </html>
  );
}
