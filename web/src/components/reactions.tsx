import { Suspense } from "react";
import { getReactions } from "@/lib/reactions";
import { ReactionBar } from "./reaction-bar";

// The fixed height stops the page from jumping when they load. If they cannot be loaded, it stays empty.
export function Reactions({ gameId }: { gameId: string }) {
  return (
    <div className="mt-4 min-h-10">
      <Suspense>
        <Loaded gameId={gameId} />
      </Suspense>
    </div>
  );
}

async function Loaded({ gameId }: { gameId: string }) {
  const reactions = await getReactions(gameId);
  return reactions && <ReactionBar gameId={gameId} reactions={reactions} />;
}
