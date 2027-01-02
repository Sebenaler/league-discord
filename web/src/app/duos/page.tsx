import type { Metadata } from "next";
import { Suspense } from "react";
import { DuoList, RivalList } from "@/components/duo-list";
import { Empty, PageTitle, SectionTitle } from "@/components/page-title";
import { RaceList } from "@/components/race-list";
import { getDuos, getPlayers } from "@/lib/data";
import { bestDuos, MIN_GAMES, rivalries } from "@/lib/duos";
import { ladderRaces } from "@/lib/races";

export const metadata: Metadata = { title: "Duos" };

export default function DuosPage() {
  return (
    <>
      <PageTitle note="Who wins together, and who is chasing who up the ladder. Ranked Solo/Duo only.">Duos</PageTitle>
      <Suspense fallback={<p className="text-muted">Loading duos…</p>}>
        <Duos />
      </Suspense>
    </>
  );
}

async function Duos() {
  const [duos, { players }] = await Promise.all([getDuos(), getPlayers()]);
  const best = bestDuos(duos);
  const races = ladderRaces(players);
  const rivals = rivalries(duos);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-12 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
      <section>
        <SectionTitle>Best duos</SectionTitle>
        {best.length ? <DuoList duos={best} /> : (
          <Empty>No duos yet. Queue up with a friend who has linked their account. After {MIN_GAMES} games together, you are ranked.</Empty>
        )}
      </section>
      <section>
        <SectionTitle>Rivalries</SectionTitle>
        {races.length ? <RaceList races={races} /> : (
          <Empty>No rivalries yet. They start when two members are less than a tier apart.</Empty>
        )}
      </section>
      {/* Friends hardly ever face each other, so this only shows once they have. */}
      {rivals.length > 0 && (
        <section>
          <SectionTitle>On opposite teams</SectionTitle>
          <RivalList duos={rivals} />
        </section>
      )}
    </div>
  );
}
