// Used by the form, the server and the database's own rule, so all three agree.
export const MAX_COMMENT = 500; // characters

export type Comment = {
  id: number;
  author: string;
  body: string;
  when: string; // like "3 hours ago"
  canDelete: boolean;
};

// What someone typed, ready to save. Returns null if there is nothing to read in it or it is too long.
export function cleanComment(typed: unknown): string | null {
  if (typeof typed !== "string") return null;
  const body = typed.replaceAll("\0", "").replaceAll("\r\n", "\n").trim(); // Postgres cannot store \0
  const readable = /[\p{L}\p{N}\p{P}\p{S}]/u.test(body); // not only invisible characters
  return readable && body.length <= MAX_COMMENT ? body : null;
}
