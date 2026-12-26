import { button, GOLD, GREEN, GREY, isStaff, mention, option, post, RED, row, TEAL, update, whisper } from './ui.js';

// Party sizes, including the host.
export const MODES = {
  'Ranked Duo': 2, 'Ranked Flex': 5, Normals: 5, ARAM: 5, Arena: 2, 'Other game': 5,
};
const COOLDOWN = 5 * 60_000;

function view(p) {
  const size = MODES[p.mode];
  const full = p.players.length >= size;
  return {
    embeds: [{
      title: p.mode,
      description: p.note ?? undefined,
      color: full || p.closed ? GOLD : TEAL,
      fields: [
        { name: `Players ${p.players.length}/${size}`, value: p.players.map(mention).join('\n') },
        { name: 'Status', value: p.closed ? 'Closed' : full ? 'Party full' : 'Looking for players' },
      ],
    }],
    components: p.closed ? [] : [row(
      button(`lfg:join:${p.id}`, 'Join', GREEN, full),
      button(`lfg:leave:${p.id}`, 'Leave', GREY),
      button(`lfg:close:${p.id}`, 'Close', RED))],
  };
}

export async function lfg(env, i, ids) {
  if (i.channel_id !== ids.lfgChannelId) return whisper(`Use this in <#${ids.lfgChannelId}>.`);
  // The server's AutoMod does not check what a bot posts, so links are refused here.
  if (/https?:|www\.|discord(\.gg|(app)?\.com)|\]\(/i.test(option(i, 'note') ?? '')) return whisper('Notes cannot contain links.');
  const user = i.member.user.id;
  const last = await env.DB.prepare('SELECT max(created_at) AS at FROM parties WHERE host = ?').bind(user).first();
  const wait = (last?.at ?? 0) + COOLDOWN - Date.now();
  if (wait > 0) return whisper(`You can post again in ${Math.ceil(wait / 60_000)} min.`);
  const p = { id: i.id, mode: option(i, 'mode'), note: option(i, 'note') ?? null, players: [user], closed: 0 };
  await env.DB.prepare('INSERT INTO parties (id, host, mode, note, players, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(p.id, user, p.mode, p.note, JSON.stringify(p.players), Date.now()).run();
  return post({ ...view(p), content: `<@&${ids.queuePingId}>`, allowed_mentions: { roles: [ids.queuePingId] } });
}

export async function partyButton(env, i, ids, later) {
  const [, action, id] = i.data.custom_id.split(':');
  const user = i.member.user.id;
  // Saves only if nobody else changed the party meanwhile; otherwise looks again.
  for (let attempt = 0; attempt < 5; attempt++) {
    const saved = await env.DB.prepare('SELECT * FROM parties WHERE id = ?').bind(id).first();
    if (!saved || saved.closed) return whisper('This party is closed.');
    const p = { ...saved, players: JSON.parse(saved.players) };
    const inside = p.players.includes(user);
    if (action === 'join') {
      if (inside) return whisper('You are already in this party.');
      if (p.players.length >= MODES[p.mode]) return whisper('This party is full.');
      p.players.push(user);
    } else if (action === 'leave') {
      if (!inside) return whisper('You are not in this party.');
      if (p.players.length === 1) p.closed = 1;
      else p.players = p.players.filter((x) => x !== user);
    } else {
      if (p.players[0] !== user && !isStaff(i)) return whisper('Only the host can close this party.');
      p.closed = 1;
    }
    const { meta } = await env.DB.prepare('UPDATE parties SET players = ?, closed = ? WHERE id = ? AND players = ? AND closed = 0')
      .bind(JSON.stringify(p.players), p.closed, id, saved.players).run();
    if (!meta.changes) continue;
    if (action === 'join' && p.players.length === MODES[p.mode]) {
      later({ content: `Your ${p.mode} party is ready! ${p.players.map(mention).join(' ')}`,
        allowed_mentions: { users: p.players } });
    }
    return update(view(p));
  }
  return whisper('Lots of people are clicking at once. Try again.');
}
