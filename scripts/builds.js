// Saves the items and runes that /random picks from in worker/src/builds.json. Run it after a new patch, and commit
// the file. `npm run prepare-worker` runs it too. It needs no keys.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const CDN = 'https://ddragon.leagueoflegends.com';
const BOOTS = 2; // boots from the shop. 3 is an upgrade that is earned during a game.

// Which themes in worker/src/random.js an item suits.
const THEMES = {
  ap: (i) => i.tags.includes('SpellDamage'),
  crit: (i) => i.tags.includes('CriticalStrike'),
  tank: (i) => ['Armor', 'SpellBlock', 'Health'].some((t) => i.tags.includes(t))
    && !['Damage', 'SpellDamage', 'CriticalStrike'].some((t) => i.tags.includes(t)),
  lethality: (i) => /Lethality/.test(i.description),
  speed: (i) => i.tags.includes('AttackSpeed'),
  support: (i) => i.gold.total <= 2500 && /Heal and Shield|\ball(y|ies)\b/i.test(i.description),
};

// The shop refuses two items that share one of these. Most are passives with the same name.
function groups({ description }) {
  const passives = [...description.matchAll(/<passive>([^<]+)</g)].map((m) => m[1]);
  const words = description.replace(/<[^>]+>/g, '');
  return [...new Set([...passives, ...['Armor', 'Magic'].filter((kind) => new RegExp(`\\d%\\s*${kind} Penetration`).test(words))])];
}

// items and runes: Riot's item.json and runesReforged.json.
export function pickBuilds({ data }, runes) {
  // Longer IDs are copies for other modes. Some have the same name.
  const shop = Object.entries(data).filter(([id, i]) => id < 10_000 && i.maps[11] && i.gold.purchasable
    && i.inStore !== false && !i.requiredChampion && !i.requiredAlly).map(([, i]) => i);
  const finished = shop.filter((i) => !i.into && i.gold.total >= 2000 && !i.tags.includes('Boots'));
  const all = finished.map(groups);
  const shared = (g) => all.filter((x) => x.includes(g)).length > 1;
  return {
    boots: shop.filter((i) => i.tags.includes('Boots') && i.depth === BOOTS).map((i) => i.name),
    keystones: runes.flatMap((tree) => tree.slots[0].runes.map((r) => r.name)),
    items: finished.map((i, n) => ({ name: i.name,
      themes: Object.keys(THEMES).filter((t) => THEMES[t](i)), groups: all[n].filter(shared) })),
  };
}

async function main() {
  const get = async (path) => {
    const res = await fetch(`${CDN}${path}`);
    if (!res.ok) throw new Error(`Riot returned ${res.status} for ${path}`);
    return res.json();
  };
  const [version] = await get('/api/versions.json');
  const { items, ...rest } = pickBuilds(...await Promise.all(
    ['item', 'runesReforged'].map((file) => get(`/cdn/${version}/data/en_US/${file}.json`))));
  // One item on each line, so a new patch is easy to read in Git.
  const head = Object.entries(rest).map(([key, value]) => `  "${key}": ${JSON.stringify(value)},\n`).join('');
  await writeFile(new URL('../worker/src/builds.json', import.meta.url),
    `{\n${head}  "items": [\n${items.map((i) => `    ${JSON.stringify(i)}`).join(',\n')}\n  ]\n}\n`);
  console.log(`+ worker/src/builds.json (${items.length} items from patch ${version})`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
