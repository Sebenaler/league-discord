import { and, asc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { comments, members } from "./schema";

// Only the queries. They trust whoever calls them, so pages and actions use lib/comments.ts instead.
// The database is passed in, so tests can use their own.
type Db = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

// Oldest first, like a chat.
export const commentsOn = (db: Db, matchId: string) => db
  .select({ id: comments.id, authorId: comments.authorId, author: members.name, body: comments.body, createdAt: comments.createdAt })
  .from(comments)
  .innerJoin(members, eq(members.id, comments.authorId))
  .where(eq(comments.matchId, matchId))
  .orderBy(asc(comments.createdAt), asc(comments.id));

export async function saveComment(db: Db, author: { id: string; name: string }, matchId: string, body: string) {
  // Adds the author the first time, and keeps their name up to date after that.
  await db.insert(members).values({ id: author.id, name: author.name })
    .onConflictDoUpdate({ target: members.id, set: { name: author.name } });
  await db.insert(comments).values({ matchId, authorId: author.id, body });
}

// Does nothing unless the comment is theirs.
export const removeComment = (db: Db, authorId: string, id: number) => db
  .delete(comments)
  .where(and(eq(comments.id, id), eq(comments.authorId, authorId)));
