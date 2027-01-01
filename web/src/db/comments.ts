import { and, asc, eq } from "drizzle-orm";
import { saveMember, type Db } from "./members";
import { comments, members } from "./schema";

// Oldest first, like a chat.
export const commentsOn = (db: Db, matchId: string) => db
  .select({ id: comments.id, authorId: comments.authorId, author: members.name, body: comments.body, createdAt: comments.createdAt })
  .from(comments)
  .innerJoin(members, eq(members.id, comments.authorId))
  .where(eq(comments.matchId, matchId))
  .orderBy(asc(comments.createdAt), asc(comments.id));

export async function saveComment(db: Db, author: { id: string; name: string }, matchId: string, body: string) {
  await saveMember(db, author);
  await db.insert(comments).values({ matchId, authorId: author.id, body });
}

// Does nothing unless the comment is theirs. Returns whether it was.
export async function removeOwnComment(db: Db, authorId: string, id: number) {
  const gone = await db.delete(comments).where(and(eq(comments.id, id), eq(comments.authorId, authorId))).returning({ id: comments.id });
  return gone.length > 0;
}

// Whoever wrote it, so check that the person asking is staff first.
export const removeAnyComment = (db: Db, id: number) => db.delete(comments).where(eq(comments.id, id));
