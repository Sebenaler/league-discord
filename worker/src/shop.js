import { discord } from './api.js';
import { balance, openWallet } from './gold.js';
import { button, EPHEMERAL, GOLD, GREEN, mention, pick, post, row } from './ui.js';

const BOOST = { price: 200, games: 5 };
const ROAST = 150;
const ROASTS = [
  (t) => `${t} has a ward score that rounds down to zero.`,
  (t) => `${t} flashes forward, then types "lag".`,
  (t) => `${t} gives the enemy team its best win condition.`,
  (t) => `${t} has a power spike scheduled for next season.`,
  (t) => `${t} could miss a targeted ability.`,
  (t) => `${t} treats the minimap as decoration.`,
  (t) => `${t} pings "on my way" from the fountain.`,
  (t) => `${t} buys a Control Ward and saves it for a special occasion.`,
  (t) => `${t} was solo killed by a cannon minion and blamed the jungler.`,
  (t) => `${t} says "scaling" at 0/7.`,
];

export function createShop(ids, { postLeaderboard }) {
  async function open(env, i) {
    const user = i.member.user.id;
    const [, wallet, titles, boost] = await env.DB.batch([
      openWallet(env, user),
      env.DB.prepare('SELECT gold FROM wallets WHERE discord_id = ?').bind(user),
      env.DB.prepare('SELECT * FROM titles WHERE discord_id = ?').bind(user),
      env.DB.prepare('SELECT games FROM boosts WHERE discord_id = ?').bind(user),
    ]);
    const owned = new Map(titles.results.map((t) => [t.role_id, t.worn]));
    const left = boost.results[0]?.games ?? 0;
    return post({ flags: EPHEMERAL, embeds: [{
      title: 'Shop', color: GOLD, description: [
        `You have **${wallet.results[0].gold}** gold.`,
        '**Titles** show by your name on the leaderboard and in game posts, and color your name.',
        `**Double gold** doubles what your next ${BOOST.games} ranked games pay. ${left ? `You have ${left} left.` : ''}`,
        `**Roast a friend** makes the bot post a joke about them in <#${ids.chatChannelId}>.`,
      ].join('\n\n'),
    }], components: [
      row({ type: 3, custom_id: 'shop:title', placeholder: 'Buy, wear or take off a title', options: ids.shop.map((s) => ({
        label: s.name, value: s.id,
        description: !owned.has(s.id) ? `${s.price} gold` : owned.get(s.id) ? 'Wearing it. Choose to take it off' : 'Owned. Choose to wear it',
      })) }),
      row({ type: 5, custom_id: 'shop:roast', placeholder: `Roast a friend (${ROAST} gold)` }),
      row(button('shop:boost', `Double gold for ${BOOST.games} games (${BOOST.price} gold)`, GREEN)),
    ] });
  }

  const give = (env, user, amount) =>
    env.DB.prepare('UPDATE wallets SET gold = gold + ? WHERE discord_id = ?').bind(amount, user).run();

  // Returns true if they could afford it.
  async function charge(env, user, price) {
    const [, paid] = await env.DB.batch([
      openWallet(env, user),
      env.DB.prepare('UPDATE wallets SET gold = gold - ? WHERE discord_id = ? AND gold >= ?').bind(price, user, price),
    ]);
    return paid.meta.changes > 0;
  }
  const tooPoor = async (env, user, price) => ({ content: `That costs ${price} gold and you have ${await balance(env, user)}.` });

  // Wears one title, or none if roleId is null. Returns false if Discord refused the role.
  async function wear(env, user, roleId) {
    await env.DB.prepare('UPDATE titles SET worn = (role_id IS ?) WHERE discord_id = ?').bind(roleId, user).run();
    let done = true;
    try {
      const path = `/guilds/${ids.guildId}/members/${user}`;
      const { roles } = await discord(env, 'GET', path);
      const next = [...roles.filter((r) => !ids.shop.some((s) => s.id === r)), ...(roleId ? [roleId] : [])];
      await discord(env, 'PATCH', path, { roles: next });
    } catch (e) {
      console.error(e.message);
      done = false;
    }
    await postLeaderboard(env).catch((e) => console.error(e.message));
    return done;
  }

  async function title(env, user, roleId) {
    const item = ids.shop.find((s) => s.id === roleId);
    if (!item) return { content: 'That is no longer for sale.' };
    const owned = await env.DB.prepare('SELECT worn FROM titles WHERE discord_id = ? AND role_id = ?').bind(user, roleId).first();
    if (owned?.worn) {
      await wear(env, user, null);
      return { content: `You took off **${item.name}**. You still own it.` };
    }
    if (!owned) {
      if (!await charge(env, user, item.price)) return tooPoor(env, user, item.price);
      const { meta } = await env.DB.prepare('INSERT OR IGNORE INTO titles (discord_id, role_id) VALUES (?, ?)').bind(user, roleId).run();
      if (!meta.changes) await give(env, user, item.price); // bought twice at once
    }
    const done = await wear(env, user, roleId);
    return { content: `You are now **${item.name}**. ${await balance(env, user)} gold left.${done ? '' : ' Discord would not change your roles, so your name color stays the same. Please tell an admin.'}` };
  }

  async function boost(env, user) {
    if (!await charge(env, user, BOOST.price)) return tooPoor(env, user, BOOST.price);
    await env.DB.prepare('INSERT INTO boosts VALUES (?1, ?2) ON CONFLICT (discord_id) DO UPDATE SET games = games + ?2')
      .bind(user, BOOST.games).run();
    const { games } = await env.DB.prepare('SELECT games FROM boosts WHERE discord_id = ?').bind(user).first();
    return { content: `Your next ${games} ranked games pay double. Go win some.` };
  }

  async function roast(env, user, target, isBot) {
    if (isBot) return { content: 'Bots have no feelings to hurt. Pick a person.' };
    if (!await charge(env, user, ROAST)) return tooPoor(env, user, ROAST);
    try {
      await discord(env, 'POST', `/channels/${ids.chatChannelId}/messages`, {
        content: `🎤 ${pick(ROASTS)(mention(target))}\n-# Paid for by ${mention(user)}`, allowed_mentions: { parse: [] },
      });
    } catch (e) {
      console.error(e.message);
      await give(env, user, ROAST);
      return { content: 'The roast could not be posted, so you were refunded.' };
    }
    return { content: `Delivered in <#${ids.chatChannelId}>. ${await balance(env, user)} gold left.` };
  }

  function choose(env, i) {
    const user = i.member.user.id;
    const value = i.data.values?.[0];
    const kind = i.data.custom_id.split(':')[1];
    if (kind === 'title') return title(env, user, value);
    if (kind === 'roast') return roast(env, user, value, i.data.resolved?.users?.[value]?.bot);
    if (kind === 'boost') return boost(env, user);
    return { content: 'The shop has changed. Use `/shop` again.' };
  }

  return { open, choose };
}
