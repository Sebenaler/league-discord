import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { members } from "./schema";

// The queries in this folder trust whoever calls them, so pages and actions use lib/ instead.
// The database is passed in, so tests can use their own.
export type Db = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

// Call this before saving something they made. Adds them the first time, and then keeps their name up to date.
export const saveMember = (db: Db, { id, name }: { id: string; name: string }) => db
  .insert(members).values({ id, name })
  .onConflictDoUpdate({ target: members.id, set: { name } });
