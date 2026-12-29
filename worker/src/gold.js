import { EPHEMERAL, GOLD, mention, post, whisper } from './ui.js';

export const START = 500;
const DAILY = 100;
const WIN = 75, LOSS = 25;

// Gold for a finished Solo/Duo game.
export const reward = (stats) => (stats.gameEndedInEarlySurrender ? 0 : stats.win ? WIN : LOSS);

export const openWallet = (env, user) =>
  env.DB.prepare('INSERT OR IGNORE INTO wallets (discord_id, gold) VALUES (?, ?)').bind(user, START);
export const balance = async (env, user) =>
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
