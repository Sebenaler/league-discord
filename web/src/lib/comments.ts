import "server-only";
import { getDb } from "@/db";
import { commentsOn, removeComment, saveComment } from "@/db/comments";
import { cleanComment, MAX_COMMENT, type Comment } from "./comment-text";
import { getGame } from "./data";
import { ago } from "./format";
import { getMember, requireMember } from "./session";

// Returns null if the database cannot be reached, so the rest of the page still works.
export async function getComments(gameId: string): Promise<Comment[] | null> {
  const me = await requireMember();
  try {
    const rows = await commentsOn(getDb(), gameId);
    return rows.map((c) => ({ id: c.id, author: c.author, body: c.body, when: ago(c.createdAt.getTime()), mine: c.authorId === me.id }));
  } catch (e) {
    console.error("Could not load comments", e);
    return null;
  }
}

// These two return what went wrong, or null if it worked. Anyone can call a server action with any
// values, not only through the form, so each checks everything again.
const SIGNED_OUT = "You are signed out. Copy anything you wrote, then sign in again.";
const FAILED = "Something went wrong. Please try again.";

export async function addComment(gameId: unknown, typed: unknown): Promise<string | null> {
  const me = await getMember();
  if (!me) return SIGNED_OUT;
  const body = cleanComment(typed);
  if (!body) return `Write between 1 and ${MAX_COMMENT} characters.`;
  try {
    // The database cannot check this, because games are in the bot's database.
    if (typeof gameId !== "string" || !await getGame(gameId)) return "This game is no longer shown.";
    await saveComment(getDb(), me, gameId, body);
    return null;
  } catch (e) {
    console.error("Could not save a comment", e);
    return FAILED;
  }
}

export async function deleteComment(id: unknown): Promise<string | null> {
  const me = await getMember();
  if (!me) return SIGNED_OUT;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1) return FAILED;
  try {
    await removeComment(getDb(), me.id, id);
    return null;
  } catch (e) {
    console.error("Could not delete a comment", e);
    return FAILED;
  }
}
