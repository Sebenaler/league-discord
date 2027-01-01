import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { MAX_COMMENT } from "../lib/comment-text";

// The website's own tables. Stats stay in the bot's database.
// After a change here, run "npm run db:generate" and commit the SQL file it writes to drizzle/.

// Everyone who has written something. One row each, so a new nickname shows on their old comments too.
export const members = pgTable("members", {
  id: text().primaryKey(), // Discord ID. Text, because it is too big for a JavaScript number.
  name: text().notNull(),
});

export const comments = pgTable("comments", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  // Riot's match ID. Games are in the bot's database, so this one cannot check that the game exists.
  matchId: text("match_id").notNull(),
  // Deleting a member deletes their comments.
  authorId: text("author_id").notNull().references(() => members.id, { onDelete: "cascade" }),
  body: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("comments_by_match").on(t.matchId, t.createdAt), // a match page reads its comments in order
  index("comments_by_author").on(t.authorId), // Postgres does not add this one for a reference by itself
  // The form checks this too, but the database has the last word.
  check("comment_length", sql`char_length(btrim(${t.body}, E' \\t\\r\\n')) > 0 AND char_length(${t.body}) <= ${sql.raw(String(MAX_COMMENT))}`),
]);
