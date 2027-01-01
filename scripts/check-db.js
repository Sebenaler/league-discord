// Stops a deploy if the live database lacks a table, view or column that schema.sql has.
//   node scripts/check-db.js
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const COLUMNS = `SELECT t.name || '.' || c.name AS name FROM sqlite_master t, pragma_table_info(t.name) c
  WHERE t.type IN ('table', 'view') AND t.name NOT LIKE 'sqlite%' AND t.name NOT LIKE '\\_cf%' ESCAPE '\\'`;
const path = (p) => fileURLToPath(new URL(p, import.meta.url));

export function missing(schema, live) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  return db.prepare(COLUMNS).all().map((r) => r.name).filter((name) => !live.includes(name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'league-leaderboard', '--remote', '--json',
    '--config', path('../worker/wrangler.jsonc'), '--command', COLUMNS], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const gone = missing(readFileSync(path('../worker/schema.sql'), 'utf8'), JSON.parse(out)[0].results.map((r) => r.name));
  if (gone.length) {
    console.error(`Not deploying. The live database is missing: ${gone.join(', ')}.\nAdd them, then run this job again. See "Automatic deploys" in README.md.`);
    process.exitCode = 1;
  } else console.log('The live database has everything in schema.sql.');
}
