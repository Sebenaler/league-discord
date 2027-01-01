import "server-only";
import { getDb } from "@/db";
import { commentsOn, removeAnyComment, removeOwnComment, saveComment } from "@/db/comments";
import { cleanComment, MAX_COMMENT, type Comment } from "./comment-text";
import { askBot } from "./bot";
import { getGame } from "./data";
import { ago } from "./format";
import { getMember, requireMember } from "./session";

// Returns null if the database cannot be reached, so the rest of the page still works.
export async function getComments(gameId: string): Promise<Comment[] | null> {
  const me = await requireMember();
  try {
    const rows = await commentsOn(getDb(), gameId);
    const staff = rows.some((c) => c.authorId !== me.id) && await isStaff(me.id).catch((e) => {
      console.error("Could not check who is staff", e);
      return false; // only hides some buttons
    });
    return rows.map((c) => ({
      id: c.id, author: c.author, body: c.body, when: ago(c.createdAt.getTime()), canDelete: staff || c.authorId === me.id,
    }));
  } catch (e) {
    console.error("Could not load comments", e);
    return null;
  }
}

// Asked every time and never saved, so someone who stops being staff loses this at once.
const isStaff = async (id: string) => (await askBot<{ staff: boolean }>(`/api/staff/${id}`)).staff;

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
    return await saveComment(getDb(), me, gameId, body) ? null : "You are commenting very quickly. Wait a minute, then try again.";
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
    if (await removeOwnComment(getDb(), me.id, id)) return null;
    // Not theirs, or already gone. Staff may delete anyone's, and the button showing is no proof of that.
    if (!await isStaff(me.id)) return "That comment is already gone, or is not yours to delete.";
    await removeAnyComment(getDb(), id);
    return null;
  } catch (e) {
    console.error("Could not delete a comment", e);
    return FAILED;
  }
}
