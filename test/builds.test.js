import assert from 'node:assert/strict';
import test from 'node:test';
import { pickBuilds } from '../scripts/builds.js';

const item = (name, extra = {}) => ({ name, description: '', tags: [], maps: { 11: true }, gold: { total: 3000, purchasable: true }, ...extra });

test('builds: keeps finished items that Summoner\'s Rift sells, with what clashes', () => {
  const blade = { description: '<passive>Spellblade</passive> x <passive>Only Mine</passive>' };
  const { items, boots, keystones } = pickBuilds({ data: {
    1: item('Sheen Sword', { ...blade, tags: ['CriticalStrike'] }), 
    2: item('Sheen Staff', { description: '<passive>Spellblade</passive>', tags: ['SpellDamage'] }),
    3: item('Part', { into: ['1'] }), 4: item('Other Map', { maps: { 11: false } }), 5: item('Not Sold', { gold: { total: 3000, purchasable: false } }),
    6: item('Fast Boots', { tags: ['Boots'], depth: 2 }), 7: item('Earned Boots', { tags: ['Boots'], depth: 3 }), 320001: item('Sheen Sword') } },
  [{ slots: [{ runes: [{ name: 'Electrocute' }] }, { runes: [{ name: 'Small' }] }] }]);
  assert.deepEqual(items, [{ name: 'Sheen Sword', themes: ['crit'], groups: ['Spellblade'] }, { name: 'Sheen Staff', themes: ['ap'], groups: ['Spellblade'] }]);
  assert.deepEqual([boots, keystones], [['Fast Boots'], ['Electrocute']]);
});
