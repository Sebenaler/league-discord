import { EPHEMERAL, GOLD, isStaff, mention, pick, post, whisper } from './ui.js';

// Custom messages, posted in chat when a chosen player loses a ranked game.
// They are kept by Riot ID, so they can be added before the player links.
const MAX = 15; // per player, so a list fits in one reply
const RIOT_ID = /^\s*([^#]{3,16}?)\s*#\s*([^#\s]{3,5})\s*$/u;

// Fills in one of the player's messages, or returns null if they have none.
export function lossMessage(messages, member, stats, champion, streak) {
  const mine = messages.filter((m) => m.riot_id.toLowerCase() === member.riot_id.toLowerCase());
  if (!mine.length) return null;
  const values = {
    player: mention(member.discord_id), champion, streak: Math.abs(streak),
    kda: `${stats.kills}/${stats.deaths}/${stats.assists}`, deaths: stats.deaths,
  };
  // Alerts share one Discord message, so each one is kept short.
  return `💀 ${pick(mine).message.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? values[key] : all))}`.slice(0, 400);
}

export async function lossCommand(env, i) {
  if (!isStaff(i)) return whisper('Only staff can manage loss messages.');
  const { name: action, options = [] } = i.data.options[0];
  const value = (name) => options.find((o) => o.name === name)?.value;

  if (action === 'remove') {
    const { meta } = await env.DB.prepare('DELETE FROM loss_messages WHERE id = ?').bind(value('number')).run();
    return whisper(meta.changes ? 'Removed.' : 'There is no message with that number. Use `/lossmessage list` to see them.');
  }

  const match = RIOT_ID.exec(value('player'));
  if (!match) return whisper('That does not look like a Riot ID. Use the format `Name#NA1`.');
  const riotId = `${match[1]}#${match[2]}`;
  const linked = await env.DB.prepare('SELECT 1 FROM members WHERE riot_id = ? COLLATE NOCASE').bind(riotId).first();
  const note = linked ? '' : `\n**${riotId}** has not linked yet. Nothing is posted until they use \`/link\`.`;

  if (action === 'add') {
    const message = value('message').trim();
    if (!message) return whisper('The message is empty.');
    const { meta } = await env.DB.prepare(`INSERT INTO loss_messages (riot_id, message)
      SELECT ?1, ?2 WHERE (SELECT count(*) FROM loss_messages WHERE riot_id = ?1) < ?3`).bind(riotId, message, MAX).run();
    return whisper(meta.changes ? `Added for **${riotId}**: ${message}${note}`
      : `**${riotId}** already has ${MAX} messages. Remove one first.`);
  }

  const { results } = await env.DB.prepare('SELECT * FROM loss_messages WHERE riot_id = ? ORDER BY id').bind(riotId).all();
  return post({ flags: EPHEMERAL, embeds: [{ title: `Loss messages for ${riotId}`, color: GOLD,
    description: (results.map((m) => `**${m.id}** · ${m.message}`).join('\n') || 'None yet.') + note }] });
}

// Suggests Riot IDs while staff type the player option.
export async function suggestPlayers(env, i) {
  const typed = i.data.options?.[0]?.options?.find((o) => o.focused)?.value ?? '';
  const { results } = isStaff(i) ? await env.DB.prepare(`SELECT riot_id FROM loss_messages UNION SELECT riot_id FROM members`).all() : { results: [] };
  const names = new Map(results.map((r) => [r.riot_id.toLowerCase(), r.riot_id]));
  return Response.json({ type: 8, data: { choices: [...names].filter(([key]) => key.includes(typed.toLowerCase()))
    .slice(0, 25).map(([, name]) => ({ name, value: name })) } });
}
