import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, expect, test } from "vitest";
import { comments, MAX_COMMENT, members } from "./schema";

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
