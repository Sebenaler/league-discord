import assert from 'node:assert/strict';
import test from 'node:test';
import { ContainerBuilder } from 'discord.js';
import { randomBuild } from '../src/random.js';
import { builds, words, world } from './world.js';

const champion = (id, tags, range = 550) => ({ key: 1, id, name: id, title: 'x', tags, range });
const many = (c, count = 2000) => Array.from({ length: count }, () => randomBuild([c], builds));
const item = new Map(builds.items.map((i) => [i.name, i]));

test('random: everyone sees a champion with six items, a rune and two spells', async () => {
  const w = world();
  const { type, data } = await w.cmd('u1', 'random');
  assert.equal(type, 4);
  assert.equal(data.flags, 1 << 15); // not hidden
  assert.match(words(data), /## 🎲 .*Ahri\n[^]*1\. .+\n2\. .+\n3\. .+\n4\. .+\n5\. .+\n6\. .+\n\*\*Rune:\*\* .+\n\*\*Spells:\*\* .+ and .+/);
  new ContainerBuilder(data.components[0]).toJSON(); // throws if invalid
});

test('random: the shop would sell every build', () => {
  for (const c of [champion('Ahri', ['Mage']), champion('Jinx', ['Marksman']), champion('Garen', ['Fighter', 'Tank'], 175), champion('Lillia', ['Fighter', 'Mage'], 325)]) {
    for (const { items, spells } of many(c)) {
      assert.equal(new Set(items).size, 6);
      assert.ok(builds.boots.includes(items[0]));
      const groups = items.slice(1).flatMap((name) => item.get(name).groups);
      assert.equal(new Set(groups).size, groups.length, items.join());
      assert.notEqual(spells[0], spells[1]);
      if (c.range < 500) assert.ok(!items.includes("Runaan's Hurricane"));
    }
  }
});

test('random: the theme never suits the champion', () => {
  const titles = (c) => new Set(many(c).map((b) => b.title));
  assert.deepEqual([...titles(champion('Jinx', ['Marksman']))].sort(), ['AP Jinx', 'Enchanter Jinx', 'Full tank Jinx', 'Total chaos Jinx']);
  assert.ok(!titles(champion('Lux', ['Mage', 'Support'])).has('AP Lux'));
  assert.ok(!titles(champion('Katarina', ['Assassin'])).has('AP Katarina'));
  assert.ok(!titles(champion('Yasuo', ['Fighter', 'Assassin'], 175)).has('Full crit Yasuo'));
});

test('random: Cassiopeia gets six items and no boots', () => {
  for (const { items } of many(champion('Cassiopeia', ['Mage']), 200)) {
    assert.equal(items.length, 6);
    assert.ok(!items.some((name) => builds.boots.includes(name)));
  }
});
