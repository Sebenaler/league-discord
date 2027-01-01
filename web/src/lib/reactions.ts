import "server-only";
import { getDb } from "@/db";
import { addReaction, reactionsOn, removeReaction } from "@/db/reactions";
import { getGame } from "./data";
import { groupReactions, isEmoji, type Reaction } from "./reaction-list";
import { getMember, requireMember } from "./session";

// Returns null if the database cannot be reached, so the rest of the page still works.
export async function getReactions(gameId: string): Promise<Reaction[] | null> {
  const me = await requireMember();
  try {
    return groupReactions(await reactionsOn(getDb(), gameId), me.id);
  } catch (e) {
    console.error("Could not load reactions", e);
    return null;
  }
}

// Returns what went wrong, or null. Takes on or off instead of "switch it", so a repeated or late request
// cannot end up the wrong way round. Checks everything, because anyone can call a server action directly.
export async function setReaction(gameId: unknown, emoji: unknown, on: unknown): Promise<string | null> {
  const me = await getMember();
  if (!me) return "You are signed out. Sign in again to react.";
  if (!isEmoji(emoji) || typeof on !== "boolean") return "That reaction is not available.";
  try {
    if (typeof gameId !== "string" || !await getGame(gameId)) return "This game is no longer shown.";
    if (on) await addReaction(getDb(), me, gameId, emoji);
    else await removeReaction(getDb(), me.id, gameId, emoji);
    return null;
  } catch (e) {
    console.error("Could not save a reaction", e);
    return "Something went wrong. Please try again.";
  }
}
