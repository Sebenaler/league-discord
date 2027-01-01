import { and, asc, eq } from "drizzle-orm";
import { saveMember, type Db } from "./members";
import { members, reactions } from "./schema";

export const reactionsOn = (db: Db, matchId: string) => db
  .select({ emoji: reactions.emoji, memberId: reactions.memberId, name: members.name })
  .from(reactions)
  .innerJoin(members, eq(members.id, reactions.memberId))
  .where(eq(reactions.matchId, matchId))
  .orderBy(asc(members.name), asc(members.id));

// Both are safe to repeat: adding twice keeps one, and removing one that is gone does nothing.
export async function addReaction(db: Db, member: { id: string; name: string }, matchId: string, emoji: string) {
  await saveMember(db, member);
  await db.insert(reactions).values({ matchId, memberId: member.id, emoji }).onConflictDoNothing();
}

export const removeReaction = (db: Db, memberId: string, matchId: string, emoji: string) => db
  .delete(reactions)
  .where(and(eq(reactions.matchId, matchId), eq(reactions.memberId, memberId), eq(reactions.emoji, emoji)));
