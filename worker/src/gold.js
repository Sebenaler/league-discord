import { EPHEMERAL, GOLD, mention, post, row, whisper } from './ui.js';
import { discord } from './api.js';

export const START = 500;
const DAILY = 100;
const WIN = 75, LOSS = 25;

// Gold for a finished Solo/Duo game.
export const reward = (stats) => (stats.gameEndedInEarlySurrender ? 0 : stats.win ? WIN : LOSS);

export const openWallet = (env, user) =>
  env.DB.prepare('INSERT OR IGNORE INTO wallets (discord_id, gold) VALUES (?, ?)').bind(user, START);
const balance = async (env, user) =>
  (await env.DB.prepare('SELECT gold FROM wallets WHERE discord_id = ?').bind(user).first())?.gold ?? START;

export async function gold(env, i) {
  const user = i.member.user.id;
  await openWallet(env, user).run();
  const { results } = await env.DB.prepare('SELECT * FROM wallets ORDER BY gold DESC LIMIT 10').all();
  return post({ flags: EPHEMERAL, embeds: [{
    title: `You have ${await balance(env, user)} gold`, color: GOLD,
    description: results.map((w, n) => `**${n + 1}.** ${mention(w.discord_id)}: ${w.gold}`).join('\n'),
    footer: { text: 'Earn more with /daily and ranked Solo/Duo games. Spend it in /shop. Gold is just for fun and has no cash value.' },
  }] });
}

export async function daily(env, i) {
  const user = i.member.user.id;
  const today = new Date().toISOString().slice(0, 10);
  const [, paid] = await env.DB.batch([
    openWallet(env, user),
    env.DB.prepare('UPDATE wallets SET gold = gold + ?, daily = ? WHERE discord_id = ? AND (daily IS NULL OR daily != ?)')
      .bind(DAILY, today, user, today),
  ]);
  const next = Math.floor(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1) / 1000);
  return whisper(paid.meta.changes
    ? `+${DAILY} gold! You now have ${await balance(env, user)}.`
    : `You already claimed today. Come back <t:${next}:R>.`);
}

export function shop(env, i, ids) {
  return post({ flags: EPHEMERAL, embeds: [{
    title: 'Shop', color: GOLD, description: 'Pick a role to buy it. All sales are final, just like your 0/10 power spike.',
  }], components: [row({
    type: 3, custom_id: 'shop:buy', placeholder: 'Choose a role',
    options: ids.shop.map((s) => ({ label: s.name, value: s.id, description: `${s.price} gold` })),
  })] });
}

export async function buy(env, i, ids) {
  const user = i.member.user.id;
  const item = ids.shop.find((s) => s.id === i.data.values[0]);
  if (!item) return whisper('That is no longer for sale.');
  if (i.member.roles.includes(item.id)) return whisper('You already own that one.');
  const [, paid] = await env.DB.batch([
    openWallet(env, user),
    env.DB.prepare('UPDATE wallets SET gold = gold - ? WHERE discord_id = ? AND gold >= ?').bind(item.price, user, item.price),
  ]);
  if (!paid.meta.changes) return whisper(`You need ${item.price} gold and have ${await balance(env, user)}.`);
  try {
    await discord(env, 'PUT', `/guilds/${ids.guildId}/members/${user}/roles/${item.id}`);
  } catch (e) {
    console.error(e.message);
    await env.DB.prepare('UPDATE wallets SET gold = gold + ? WHERE discord_id = ?').bind(item.price, user).run();
    return whisper('Discord would not give you the role, so you were refunded. Please tell an admin.');
  }
  return whisper(`You are now **${item.name}**. ${await balance(env, user)} gold left.`);
}
