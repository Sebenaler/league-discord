"use client";

import { startTransition, useOptimistic, useState } from "react";
import { setReactionAction } from "@/lib/actions";
import type { Reaction } from "@/lib/reaction-list";

export function ReactionBar({ gameId, reactions }: { gameId: string; reactions: Reaction[] }) {
  // As in comment-thread.tsx: a click shows at once, and undoes itself if it could not be saved.
  const [shown, change] = useOptimistic(reactions, (list, { emoji, on }: { emoji: string; on: boolean }) => (
    list.map((r) => (r.emoji === emoji ? { ...r, mine: on } : r))
  ));
  const [problem, setProblem] = useState<string | null>(null);

  const click = ({ emoji, mine }: Reaction) => {
    setProblem(null);
    startTransition(async () => {
      change({ emoji, on: !mine });
      const wrong = await setReactionAction(gameId, emoji, !mine).catch(() => "The website could not be reached. Please try again.");
      if (wrong) startTransition(() => setProblem(wrong));
    });
  };

  return (
    <>
      <div role="group" aria-label="Reactions" className="flex flex-wrap gap-2">
        {shown.map((r) => {
          const names = [...(r.mine ? ["You"] : []), ...r.others];
          return (
            <button
              key={r.emoji}
              type="button"
              aria-pressed={r.mine}
              aria-label={`${r.label}: ${names.join(", ") || "nobody yet"}`}
              title={names.join(", ") || r.label}
              onClick={() => click(r)}
              className={`flex h-10 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-full border px-3 hover:border-gold ${r.mine ? "border-gold bg-line" : "border-line bg-panel"}`}
            >
              <span aria-hidden>{r.emoji}</span>
              {names.length > 0 && <span aria-hidden className="text-sm tabular-nums">{names.length}</span>}
            </button>
          );
        })}
      </div>
      <p role="alert" className="mt-2 text-sm text-loss empty:hidden">{problem}</p>
    </>
  );
}
