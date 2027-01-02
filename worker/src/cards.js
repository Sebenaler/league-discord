import { ranks } from '../../server.config.js';
import { formatRank, rankName, text, title, V2 } from './ranks.js';
import { GOLD, mention, pick, TEAL } from './ui.js';

// The cards posted in chat. Each is one container; `pack` puts them into messages.
const FIRE = 0xff7a1a, ICE = 0x6ec6ff, RED = 0xcd4545, GREY = 0x5c6370;
export const NO_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';
// Discord's limits for one message. Characters are kept a little lower.
const MAX_PARTS = 40, MAX_TEXT = 3800;

export const rankColor = (tier) => ranks.find((r) => r.name === title(tier)).color;
export const record = (m) => {
  const games = m.wins + m.losses;
  return games ? ` · ${Math.round((m.wins / games) * 100)}% win rate · ${m.wins}W ${m.losses}L` : '';
};
// The crests are the bot's own emojis, so their pictures can be used too.
const crestUrl = (crests, tier) => {
  const id = /:(\d+)>$/.exec(crests[tier] ?? '')?.[1];
  return id && `https://cdn.discordapp.com/emojis/${id}.png?size=128`;
};
export const card = (accent_color, ...components) => ({ type: 17, accent_color, components });
export const withPicture = (content, url) => (url ? { type: 9, components: [text(content)], accessory: { type: 11, media: { url } } } : text(content));

// news: an alert from rankNews.
export function rankCard({ kind, id, from, to }, crests = {}) {
  const who = mention(id), name = rankName(to), crest = crestUrl(crests, to.tier);
  if (kind === 'division') {
    return card(rankColor(to.tier), withPicture(`📈 ${who} climbed to **${name}**\n-# ${formatRank(to)}${record(to)}`, crest));
  }
  if (kind === 'drop') {
    return card(GREY, withPicture(`📉 ${who} dropped to **${name}**\n-# ${pick(['Jungle diff, surely.', 'It was the teammates.', 'Go next.'])}`, crest));
  }
  const placed = kind === 'placed';
  return card(rankColor(to.tier), withPicture([
    `# ${placed ? '🎯' : '🎉'} ${name.toUpperCase()}`,
    `${who} ${placed ? 'finished placements!' : 'just ranked up!'}`,
    `${placed ? '' : `${rankName(from)} → `}**${name}**${record(to)}`,
    `-# ${pick(['The climb is real.', 'Someone check their replays.', 'Drinks are on them.'])}`,
  ].join('\n'), crest));
}

// passed: the members they climbed past, best first. ahead: LP between them and the best one.
export const passCard = (id, passed, rank, ahead, avatar) => card(TEAL, withPicture([
  `## 🏁 ${mention(id)} passed ${passed.slice(0, 3).map((m) => mention(m.discord_id)).join(' and ')}`,
  `**${formatRank(rank)}** · ${ahead} LP ahead`,
  `-# ${pick(['Check your mirrors.', 'The ladder has spoken.', 'Your move.'])}`,
].join('\n'), avatar ?? NO_AVATAR));

// streak: wins in a row, or losses in a row as a negative number.
export function streakCard(id, streak, avatar) {
  const won = streak > 0, length = Math.abs(streak);
  const squares = (won ? '🟩' : '🟥').repeat(Math.min(length, 10)) + (length > 10 ? ` +${length - 10}` : '');
  const joke = pick(won ? ['Someone stop them.', 'Duo invites incoming.', 'Smurf allegations pending.']
    : ['Maybe an ARAM?', 'The next one is the turnaround.', 'Losers queue is real.']);
  return card(won ? FIRE : ICE, withPicture(
    `## ${won ? '🔥' : '🧊'} ${length} Solo/Duo ${won ? 'wins' : 'losses'} in a row\n${mention(id)}\n${squares}\n-# ${joke}`, avatar ?? NO_AVATAR));
}

// champion: an entry from champions.json, or undefined if it is too new.
export function lossCard(message, stats, champion, seconds) {
  const cs = stats.totalMinionsKilled + stats.neutralMinionsKilled;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return card(RED,
    ...(champion ? [{ type: 12, items: [{ description: champion.name,
      media: { url: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion.id}_0.jpg` } }] }] : []),
    text(`### 💀 ${message}`),
    text(`-# ${champion ? `${champion.name} · ` : ''}${stats.kills}/${stats.deaths}/${stats.assists} · ${cs} CS · ${time}`));
}

export const recordCard = (id, records, game, shame) => card(shame ? RED : GOLD,
  text(`## ${shame ? '💀' : '🏆'} New server record\n${mention(id)}\n${records.join('\n')}\n-# ${game} · See them all with \`/hall\``));

const parts = (c) => 1 + [...(c.components ?? []), ...(c.accessory ? [c.accessory] : [])].reduce((n, x) => n + parts(x), 0);
const letters = (c) => (c.content?.length ?? 0) + (c.components ?? []).reduce((n, x) => n + letters(x), 0);

// Fits cards into as few messages as Discord's limits allow.
export function pack(cards) {
  const messages = [];
  let room = { parts: 0, text: 0 };
  for (const c of cards) {
    const size = { parts: parts(c), text: letters(c) };
    if (!messages.length || size.parts > room.parts || size.text > room.text) {
      messages.push({ flags: V2, allowed_mentions: { parse: [] }, components: [] });
      room = { parts: MAX_PARTS, text: MAX_TEXT };
    }
    messages.at(-1).components.push(c);
    room.parts -= size.parts;
    room.text -= size.text;
  }
  return messages;
}
