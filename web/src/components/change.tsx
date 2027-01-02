// An LP change, like +20. Null means it is not known.
export function Change({ lp }: { lp: number | null }) {
  if (lp === null) return <span className="text-muted">–</span>;
  return <span className={`tabular-nums ${lp > 0 ? "text-win" : lp < 0 ? "text-loss" : ""}`}>{lp > 0 ? `+${lp}` : lp < 0 ? `−${-lp}` : lp}</span>;
}
