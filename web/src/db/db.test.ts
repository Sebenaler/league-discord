import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, expect, test } from "vitest";
import { MAX_COMMENT } from "../lib/comment-text";
import { commentsOn, PER_MINUTE, removeAnyComment, removeOwnComment, saveComment } from "./comments";
import { comments, members } from "./schema";
import { addReaction, reactionsOn, removeReaction } from "./reactions";

// Postgres itself, running inside the test, set up by the same files as the live database.
let db: ReturnType<typeof drizzle>;
beforeEach(async () => {
  db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(members).values([{ id: "1", name: "Baron Snacks" }, { id: "2", name: "Cannon Minion" }]);
});

const write = (body: string, authorId = "1") => db.insert(comments).values({ matchId: "NA1_1", authorId, body }).returning();
const problem = (promise: Promise<unknown>) => promise.then(() => null, (e) => e.cause?.constraint ?? e);

test("saves a comment with its number and time", async () => {
  const [comment] = await write("gg");
  expect(comment).toMatchObject({ id: 1, matchId: "NA1_1", authorId: "1", body: "gg" });
  expect(Math.abs(Date.now() - comment.createdAt.getTime())).toBeLessThan(60_000);
});

test("refuses empty and very long comments", async () => {
  for (const body of ["", "  ", "\n\t "]) expect(await problem(write(body))).toBe("comment_length");
  expect(await problem(write("x".repeat(MAX_COMMENT + 1)))).toBe("comment_length");
  expect(await problem(write("é".repeat(MAX_COMMENT)))).toBe(null);
});

test("needs a known author, and deletes their comments with them", async () => {
  expect(await problem(write("hi", "999"))).toBe("comments_author_id_members_id_fk");
  await write("mine");
  await write("theirs", "2");
  await db.delete(members).where(eq(members.id, "1"));
  expect((await db.select().from(comments)).map((c) => c.body)).toEqual(["theirs"]);
});

test("lists one game's comments, oldest first, with each author's latest name", async () => {
  await saveComment(db, { id: "3", name: "Old Name" }, "NA1_1", "first");
  await saveComment(db, { id: "1", name: "Baron Snacks" }, "NA1_1", "second");
  await saveComment(db, { id: "3", name: "New Name" }, "NA1_2", "another game");
  const list = await commentsOn(db, "NA1_1");
  expect(list.map((c) => [c.author, c.body])).toEqual([["New Name", "first"], ["Baron Snacks", "second"]]);
});

test("limits how many comments someone can write in a minute", async () => {
  const [ann, bo] = [{ id: "1", name: "Ann" }, { id: "2", name: "Bo" }];
  for (let n = 0; n < PER_MINUTE; n++) expect(await saveComment(db, ann, `NA1_${n}`, "hi")).toBe(true);
  expect(await saveComment(db, ann, "NA1_9", "hi")).toBe(false);
  expect(await commentsOn(db, "NA1_9")).toHaveLength(0);
  expect(await saveComment(db, bo, "NA1_9", "hi")).toBe(true);
  await db.update(comments).set({ createdAt: new Date(Date.now() - 61_000) });
  expect(await saveComment(db, ann, "NA1_9", "hi")).toBe(true);
});

test("deletes a comment only for its author, or for staff", async () => {
  const [{ id }] = await write("mine");
  expect(await removeOwnComment(db, "2", id)).toBe(false);
  expect(await commentsOn(db, "NA1_1")).toHaveLength(1);
  expect(await removeOwnComment(db, "1", id)).toBe(true);
  expect(await commentsOn(db, "NA1_1")).toHaveLength(0);
  const [a] = await write("a");
  await write("b");
  await removeAnyComment(db, a.id); // for staff
  expect((await commentsOn(db, "NA1_1")).map((c) => c.body)).toEqual(["b"]);
});

test("keeps one reaction per person and emoji, and removes only your own", async () => {
  const [ann, bo] = [{ id: "1", name: "Ann" }, { id: "9", name: "Bo" }];
  await addReaction(db, ann, "NA1_1", "🔥");
  await addReaction(db, ann, "NA1_1", "🔥");
  await addReaction(db, ann, "NA1_1", "💀");
  await addReaction(db, bo, "NA1_1", "🔥");
  await addReaction(db, bo, "NA1_2", "🔥");
  const list = async () => (await reactionsOn(db, "NA1_1")).map((r) => `${r.name} ${r.emoji}`).sort();
  expect(await list()).toEqual(["Ann 💀", "Ann 🔥", "Bo 🔥"]);
  await removeReaction(db, "1", "NA1_1", "🔥");
  await removeReaction(db, "1", "NA1_1", "🔥");
  expect(await list()).toEqual(["Ann 💀", "Bo 🔥"]);
  await db.delete(members).where(eq(members.id, "9"));
  expect(await reactionsOn(db, "NA1_2")).toEqual([]);
});
