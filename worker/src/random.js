import { card } from './cards.js';
import { text, V2 } from './ranks.js';
import { pick, post } from './ui.js';

const SLOTS = 6; // including boots
const isRanged = (c) => c.range >= 300 && c.id !== 'Lillia'; // melee, with a long reach
const SPELLS = ['Flash', 'Ghost', 'Ignite', 'Exhaust', 'Heal', 'Barrier', 'Cleanse', 'Teleport'];

// Champions who often build like this, although their class does not say so.
const USES_AP = ['Akali', 'Diana', 'Ekko', 'Elise', 'Evelynn', 'Fizz', 'Gragas', 'Gwen', 'Kassadin', 'Katarina',
  'Kennen', 'Lillia', 'Mordekaiser', 'Nidalee', 'Rumble', 'Shaco', 'Singed', 'Sylas', 'Teemo'];
const USES_CRIT = ['Gangplank', 'MasterYi', 'Nilah', 'Tryndamere', 'Viego', 'Yasuo', 'Yone'];

// normal: champion classes that build like this anyway, so they never get the theme. also: single champions who do.
// scripts/builds.js decides which items suit each one.
const THEMES = [
  { key: 'ap', title: (c) => `AP ${c}`, normal: ['Mage'], also: USES_AP, joke: 'The scaling is there if you believe.' },
  { key: 'crit', title: (c) => `Full crit ${c}`, normal: ['Marksman'], also: USES_CRIT, joke: 'One of these autos will be huge.' },
  { key: 'tank', title: (c) => `Full tank ${c}`, normal: ['Tank'], joke: 'No damage, no deaths, no friends.' },
  { key: 'lethality', title: (c) => `Lethality ${c}`, normal: ['Assassin', 'Marksman'], joke: 'One combo or one surrender vote.' },
  { key: 'speed', title: (c) => `Attack speed ${c}`, normal: ['Marksman', 'Fighter'], joke: 'Hold right click and hope.' },
  { key: 'support', title: (c) => `Enchanter ${c}`, normal: ['Support'], joke: 'Your team did not ask for this.' },
  { key: null, title: (c) => `Total chaos ${c}`, normal: [], joke: 'The recommended tab has left the game.' },
];

function shuffle(list) {
  const left = [...list];
  return list.map(() => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
}

// A champion with a build that does not suit them, but that the shop would really sell.
export function randomBuild(champions, builds) {
  const champion = pick(champions);
  const theme = pick(THEMES.filter((t) => !t.normal.some((tag) => champion.tags.includes(tag)) && !t.also?.includes(champion.id)));
  // Cassiopeia cannot buy boots.
  const items = champion.id === 'Cassiopeia' ? [] : [pick(builds.boots)];
  const used = new Set();
  for (const item of shuffle(builds.items)) {
    if (items.length === SLOTS) break;
    if (theme.key && !item.themes.includes(theme.key)) continue;
    if (item.groups.some((g) => used.has(g))) continue;
    if (item.name === "Runaan's Hurricane" && !isRanged(champion)) continue; // only for ranged champions
    items.push(item.name);
    for (const g of item.groups) used.add(g);
  }
  return { champion, title: theme.title(champion.name), joke: theme.joke, items,
    keystone: pick(builds.keystones), spells: shuffle(SPELLS).slice(0, 2) };
}

export function random(champions, builds) {
  const { champion, title, joke, items, keystone, spells } = randomBuild(champions, builds);
  return post({ flags: V2, components: [card(0x9d48e0,
    { type: 12, items: [{ description: champion.name,
      media: { url: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion.id}_0.jpg` } }] },
    text(`## 🎲 ${title}\n-# ${joke}`),
    text(items.map((name, n) => `${n + 1}. ${name}`).join('\n')),
    text(`**Rune:** ${keystone}\n**Spells:** ${spells.join(' and ')}`))] });
}
