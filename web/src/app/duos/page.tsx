import type { Metadata } from "next";
import { Suspense } from "react";
import { DuoList } from "@/components/duo-list";
import { getDuos } from "@/lib/data";
import { bestDuos, MIN_GAMES, rivalries } from "@/lib/duos";

export const metadata: Metadata = { title: "Duos" };

export default function DuosPage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Duos</h1>
      <p className="mt-2 text-muted">Who wins together, and who wins when friends meet on opposite teams. Ranked Solo/Duo games only.</p>
      <Suspense fallback={<p className="mt-10 text-muted">Loading duos…</p>}>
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
    <>
      <h2 className="mt-10 mb-4 text-xl font-bold">Best duos</h2>
      {best.length ? <DuoList duos={best} kind="together" /> : (
        <p className="text-muted">No duos yet. Queue up with a friend who has linked their account. After {MIN_GAMES} games together, you are ranked.</p>
      )}
      <h2 className="mt-10 mb-4 text-xl font-bold">Rivalries</h2>
      {rivals.length ? <DuoList duos={rivals} kind="against" /> : (
        <p className="text-muted">No rivalries yet. They start when two members land on opposite teams.</p>
      )}
    </>
  );
}
