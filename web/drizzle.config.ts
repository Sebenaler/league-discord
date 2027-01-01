import { defineConfig } from "drizzle-kit";

const { DATABASE_URL_UNPOOLED, DATABASE_URL } = process.env;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // Table changes need a direct connection, not one shared through Neon's pooler.
  dbCredentials: { url: DATABASE_URL_UNPOOLED ?? DATABASE_URL ?? "" },
});
