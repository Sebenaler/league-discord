import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let db: NodePgDatabase<typeof schema> | undefined;

// Connects on first use, so the site can be built without a database.
export function getDb() {
  if (db) return db;
  const { DATABASE_URL } = process.env;
  if (!DATABASE_URL) throw new Error("Set DATABASE_URL. See web/README.md.");
  // A pool keeps connections open between requests, because opening one is slow.
  const pool = new Pool({ connectionString: DATABASE_URL, max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000 });
  pool.on("error", (e) => console.error("Lost an idle database connection:", e.message)); // otherwise it stops the server
  attachDatabasePool(pool); // closes idle connections before Vercel pauses the server
  return (db = drizzle(pool, { schema }));
}
