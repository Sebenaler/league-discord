import assert from 'node:assert/strict';
import test from 'node:test';
import { missing } from '../scripts/check-db.js';

test('a deploy is stopped by a missing table or column, but not by extra ones', () => {
  const schema = 'CREATE TABLE a (x TEXT, y TEXT); CREATE TABLE b (z INTEGER PRIMARY KEY AUTOINCREMENT);';
  assert.deepEqual(missing(schema, ['a.x', 'a.y', 'b.z', 'old.q']), []);
  assert.deepEqual(missing(schema, ['a.x']), ['a.y', 'b.z']);
});
