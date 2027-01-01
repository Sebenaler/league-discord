import assert from 'node:assert/strict';
import test from 'node:test';
import { app, world } from './world.js';

const start = () => {
  const w = world();
  w.env.STATS_KEY = 'k';
  w.guild = { owner_id: 'boss', roles: [
    { id: 'g', permissions: '1024' }, { id: 'mod', permissions: String(1 << 13) },
    { id: 'admin', permissions: '8' }, { id: 'vip', permissions: '2048' }] };
  Object.assign(w.roles, { boss: [], m: ['vip', 'mod'], a: ['admin'], v: ['vip'] });
  return w;
};
const ask = async (w, id) => {
  const res = await app.fetch(new Request(`https://x/api/staff/${id}`, { headers: { Authorization: 'Bearer k' } }), w.env);
  return [res.status, (await res.json()).staff];
};

test('staff: says whether someone is still in the server', async () => {
  const w = start();
  const member = async (id) => (await (await app.fetch(new Request(`https://x/api/staff/${id}`, { headers: { Authorization: 'Bearer k' } }), w.env)).json()).member;
  for (const id of ['boss', 'm', 'v']) assert.equal(await member(id), true, id);
  delete w.roles.v; // kicked, banned or left
  assert.equal(await member('v'), false);
});

test('staff: the owner, administrators and anyone who can manage messages', async () => {
  const w = start();
  for (const id of ['boss', 'm', 'a']) assert.deepEqual(await ask(w, id), [200, true], id);
  for (const id of ['v', 'gone']) assert.deepEqual(await ask(w, id), [200, false], id);
  w.roles.m = ['vip'];
  assert.deepEqual(await ask(w, 'm'), [200, false]); // at once, not after the next sign-in
  w.guild.roles[0].permissions = String(1 << 13); // everyone may
  assert.deepEqual(await ask(w, 'v'), [200, true]);
});

test('staff: an error is not a yes', async () => {
  const w = start();
  w.guild = null;
  assert.deepEqual(await ask(w, 'boss'), [500, undefined]);
});
