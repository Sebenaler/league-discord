import type { Metadata } from "next";
import { Suspense } from "react";
import { DuoList, RivalList } from "@/components/duo-list";
import { Empty, PageTitle, SectionTitle } from "@/components/page-title";
import { getDuos } from "@/lib/data";
import { bestDuos, MIN_GAMES, rivalries } from "@/lib/duos";

export const metadata: Metadata = { title: "Duos" };

export default function DuosPage() {
  return (
    <>
      <PageTitle note="Who wins together, and who wins when friends land on opposite teams. Ranked Solo/Duo games only.">Duos</PageTitle>
      <Suspense fallback={<p className="text-muted">Loading duos…</p>}>
        <Duos />
      </Suspense>
    </>
  );
}

async function Duos() {
  const duos = await getDuos();
  const best = bestDuos(duos);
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
        {rivals.length ? <RivalList duos={rivals} /> : (
          <Empty>No rivalries yet. They start when two members land on opposite teams.</Empty>
        )}
      </section>
    </div>
  );
}
