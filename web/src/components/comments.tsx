import { Suspense } from "react";
import { getComments } from "@/lib/comments";
import { CommentThread } from "./comment-thread";
import { SectionTitle } from "./page-title";

// Loads on its own, so a slow database does not hold up the rest of the page.
export function Comments({ gameId }: { gameId: string }) {
  return (
    <section className="mt-12 max-w-3xl">
      <SectionTitle>Comments</SectionTitle>
      <Suspense fallback={<p className="text-muted">Loading comments…</p>}>
        <Loaded gameId={gameId} />
      </Suspense>
    </section>
  );
}

async function Loaded({ gameId }: { gameId: string }) {
  const comments = await getComments(gameId);
  if (!comments) return <p className="text-muted">Comments could not be loaded. Try again in a minute.</p>;
  return <CommentThread gameId={gameId} comments={comments} />;
}
