import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { MyPageLink, SignOut } from "@/components/member-menu";
import { Nav } from "@/components/nav";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "League Companion", template: "%s · League Companion" },
  description: "Ranked stats for our League of Legends Discord server",
  robots: { index: false }, // private to the server, so keep it out of search engines
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} h-full antialiased`}>
      {/* The bottom padding keeps the phone tab bar from covering the page. */}
      <body className="flex min-h-full flex-col pb-24 sm:pb-0">
        {/* The blur is on ::before, not the header itself: a blurred parent would trap the phone tab bar inside it. */}
        <header className="z-20 sm:sticky sm:top-0 sm:before:bar">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-4 py-4 sm:px-6 sm:py-3">
            <Link href="/" className="wide text-lg">League Companion</Link>
            <div className="flex items-center gap-5">
              {/* Knowing the current page can need the address, which a prerendered page does not have yet. */}
              <Suspense>
                <Nav me={<Suspense><MyPageLink /></Suspense>} />
              </Suspense>
              <Suspense><SignOut /></Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-10">{children}</main>
        <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-xs text-muted sm:px-6">
          <p className="max-w-3xl">
            League Companion isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views or opinions of Riot
            Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all
            associated properties are trademarks or registered trademarks of Riot Games, Inc.
          </p>
        </footer>
      </body>
    </html>
  );
}
