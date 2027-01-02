// Connects the leaderboard Worker to Discord. Safe to run again.
//   npm run prepare-worker             uploads crests, posts the board, writes worker/src/ids.json
//   npm run activate -- <url>          registers commands and points Discord at the Worker
//   npm run register                   only registers commands, after one is added or changed
import { writeFile } from 'node:fs/promises';
import { ChannelType, Client, GatewayIntentBits, MessageFlags, PermissionFlagsBits, Routes } from 'discord.js';
import * as config from '../server.config.js';
import { isSafeRole, onboardingMessage } from './lib.js';
import { publicChannels } from './setup.js';
import { MODES } from '../worker/src/party.js';
import { leaderboardMessage, TIERS } from '../worker/src/ranks.js';

const CRESTS = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/images';
// Puts shop titles above ranks, so their color shows, but below any role with real
// permissions, so moderators can still act on the people wearing them.
async function sortShopRoles(guild, me) {
  const shop = config.shop.map(({ name }) => guild.roles.cache.find((r) => r.name === name && !r.managed));
  for (const [n, role] of shop.entries()) {
    if (role.colors.primaryColor === config.shop[n].color) continue;
    await role.setColors({ primaryColor: config.shop[n].color });
    console.log(`+ color for ${role.name}`);
  }
  const mine = me.roles.botRole;
  const below = [...guild.roles.cache.values()].filter((r) => r.id !== guild.id && r.id !== mine.id && r.comparePositionTo(mine) < 0)
    .sort((a, b) => b.comparePositionTo(a));
  const rest = below.filter((r) => !shop.includes(r));
  const wanted = [...rest.filter((r) => !isSafeRole(r)), ...shop, ...rest.filter(isSafeRole)];
  if (wanted.every((r, n) => r === below[n])) return;
  if (mine.rawPosition <= wanted.length) {
    console.warn(`! Title colors are hidden behind rank colors. In Server Settings > Roles, drag "${mine.name}" to the top, then run this again.`);
    return;
  }
  await guild.roles.setPositions(wanted.map((role, n) => ({ role: role.id, position: wanted.length - n })));
  console.log('+ shop titles moved above ranks');
}

const [step, url] = process.argv.slice(2);
const { DISCORD_TOKEN, GUILD_ID } = process.env;

async function prepare(guild, app) {
  const me = await guild.members.fetchMe();
  const rankRoles = {};
  for (const { name } of config.ranks) {
    const role = guild.roles.cache.find((r) => r.name === name && !r.managed);
    if (!role) throw new Error(`Role "${name}" is missing. Run setup first.`);
    if (!isSafeRole(role)) throw new Error(`Role "${name}" has moderator permissions. Remove them first.`);
    if (!role.editable) throw new Error(`The bot's role must be above "${name}" in Server Settings > Roles.`);
    rankRoles[name] = role.id;
  }
  const shop = config.shop.map(({ name, price }) => {
    const role = guild.roles.cache.find((r) => r.name === name && !r.managed);
    if (!role || !isSafeRole(role) || !role.editable) throw new Error(`Shop role "${name}" is missing or unsafe. Run setup first.`);
    return { name, price, id: role.id };
  });
  await sortShopRoles(guild, me);
  const textId = (name) => {
    const c = guild.channels.cache.find((x) => x.name === name && x.type === ChannelType.GuildText);
    if (!c) throw new Error(`Channel "${name}" is missing. Run setup first.`);
    return c.id;
  };
  const channel = guild.channels.cache.get(textId('leaderboard'));
  // Rank crests become the bot's own emojis, so it can use them in messages.
  const emojis = await guild.client.application.emojis.fetch();
  const crests = {};
  for (const tier of TIERS) {
    const name = `rank_${tier.toLowerCase()}`;
    let emoji = emojis.find((e) => e.name === name);
    if (!emoji) {
      const res = await fetch(`${CRESTS}/${tier.toLowerCase()}.png`);
      if (!res.ok) throw new Error(`Could not download the ${tier} crest (${res.status})`);
      emoji = await guild.client.application.emojis.create({ name, attachment: Buffer.from(await res.arrayBuffer()) });
      console.log(`+ emoji ${name}`);
    }
    crests[tier] = `<:${name}:${emoji.id}>`;
  }
  const mine = (await channel.messages.fetch({ limit: 50 })).filter((m) => m.author.id === me.id);
  let message = mine.find((m) => m.flags.has(MessageFlags.IsComponentsV2));
  if (!message) {
    message = await guild.client.rest.post(Routes.channelMessages(channel.id), { body: leaderboardMessage([], { crests }) });
    for (const old of mine.values()) await old.delete(); // the bot's earlier, plainer board
    console.log('+ new leaderboard message');
  }
  const { verify_key: publicKey } = await guild.client.rest.get('/applications/@me');
  const [ddragon] = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json();
  const champs = await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${ddragon}/data/en_US/champion.json`)).json();
  await writeFile(new URL('../worker/src/champions.json', import.meta.url), `${JSON.stringify(
    Object.values(champs.data).map(({ key, id, name, title, tags, partype, stats }) =>
      ({ key: Number(key), id, name, title, tags, resource: partype, range: stats.attackrange })))}\n`);
  await writeFile(new URL('../worker/src/ids.json', import.meta.url), `${JSON.stringify({
    guildId: guild.id, appId: app.id, publicKey,
    leaderboardChannelId: channel.id, leaderboardMessageId: message.id, ddragon, rankRoles, shop, crests,
    resultsChannelId: textId('match-results'),
    ownerId: guild.ownerId, staffChannelId: textId(config.staffChannel),
    chatChannelId: textId(config.chatChannel), lfgChannelId: textId(config.lfgChannel),
    queuePingId: guild.roles.cache.find((r) => r.name === config.lfgRole.name).id,
  }, null, 2)}\n`);
  console.log('+ worker/src/ids.json');
}

const player = { type: 3, name: 'player', description: 'Their Riot ID, like Name#NA1', required: true, max_length: 40, autocomplete: true };

async function register(guild) {
  await guild.commands.set([
    { name: 'link', description: 'Link your League account and join the leaderboard',
      options: [{ type: 3, name: 'riot_id', description: 'Your Riot ID, like Name#NA1', required: true, max_length: 40 }] },
    { name: 'unlink', description: 'Remove your League account and its stored data', options: [
      { type: 5, name: 'everything', description: 'Also delete your gold, guesses, shop roles, parties and website comments' }] },
    { name: 'privacy', description: 'Choose whether the server sees your Solo/Duo and Ranked 5s results', options: [
      { type: 3, name: 'results', description: 'Hidden games do not earn gold', required: true,
        choices: [{ name: 'Show', value: 'show' }, { name: 'Hide', value: 'hide' }] }] },
    { name: 'lfg', description: 'Find players for a game', options: [
      { type: 3, name: 'mode', description: 'What are you playing?', required: true,
        choices: Object.keys(MODES).map((m) => ({ name: m, value: m })) },
      { type: 3, name: 'note', description: 'For example: Gold+, need a support', max_length: 200 }] },
    { name: 'profile', description: "See a member's rank, recent games and most played champions", options: [
      { type: 6, name: 'member', description: 'Leave empty to see your own' }] },
    { name: 'gold', description: 'Your gold and the richest members' },
    { name: 'daily', description: 'Claim your free daily gold' },
    { name: 'guess', description: "Guess today's mystery champion for gold", options: [
      { type: 3, name: 'champion', description: 'Leave empty to see your clues so far', max_length: 40, autocomplete: true }] },
    { name: 'shop', description: 'Spend gold on titles, double gold and roasts' },
    { name: 'lossmessage', description: 'Custom messages for when a player loses a ranked game',
      defaultMemberPermissions: PermissionFlagsBits.ManageMessages, options: [
        { type: 1, name: 'add', description: 'Add a message. One is picked at random after each loss', options: [player,
          { type: 3, name: 'message', description: 'Can use {player} {champion} {kda} {deaths} {streak}', required: true, max_length: 200 }] },
        { type: 1, name: 'list', description: "See a player's messages and their numbers", options: [player] },
        { type: 1, name: 'remove', description: 'Remove a message', options: [
          { type: 4, name: 'number', description: 'The number shown by /lossmessage list', required: true }] },
      ] },
    { name: 'duo', description: 'See how you and a friend do together, or the best duos', options: [
      { type: 6, name: 'friend', description: 'Leave empty for the best duos in the server' }] },
    { name: 'hall', description: 'The best and worst games on the server' },
    { name: 'random', description: 'Get a random champion with a wacky build' },
    { name: 'champ', description: 'Get a random champion to play', options: [
      { type: 3, name: 'class', description: 'Limit to one class',
        choices: ['Assassin', 'Fighter', 'Mage', 'Marksman', 'Support', 'Tank'].map((c) => ({ name: c, value: c })) }] },
  ]);
  console.log('+ commands');
}

async function activate(guild, app) {
  if (!url?.startsWith('https://')) throw new Error('Give the Worker URL, starting with https://');
  // Discord calls the URL to check it before accepting it.
  await app.edit({ interactionsEndpointURL: url });
  console.log('+ Discord now sends commands to the Worker');
  await register(guild);
  // Ranks now come from Riot, so members no longer choose their own.
  const onboarding = await guild.fetchOnboarding();
  const rankIds = new Set(config.ranks.map((r) => guild.roles.cache.find((x) => x.name === r.name)?.id));
  const givesRank = (p) => p.options.some((o) => o.roles.some((r) => rankIds.has(r.id)));
  const keep = onboarding.prompts.filter((p) => !givesRank(p));
  // Discord still lists deleted channels here, but refuses to save them.
  const shown = [...onboarding.defaultChannels.keys()].filter((id) => guild.channels.cache.has(id));
  const edit = { defaultChannels: [...new Set([...shown, ...publicChannels(guild)])] };
  if (keep.size < onboarding.prompts.size) edit.prompts = keep;
  await guild.editOnboarding(edit);
  console.log('+ rank question removed from the role picker');
  const picker = guild.channels.cache.find((c) => c.name === config.rolesChannel);
  const post = (await picker?.messages.fetch({ limit: 50 }))?.find((m) => m.author.id === guild.client.user.id);
  await post?.edit(onboardingMessage());
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
try {
  const run = { prepare, activate, register }[step];
  if (!run) throw new Error('Use: connect.js prepare | connect.js activate <url> | connect.js register');
  const ready = new Promise((resolve) => client.once('clientReady', resolve));
  await client.login(DISCORD_TOKEN);
  await ready;
  const guild = await client.guilds.fetch(GUILD_ID);
  await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
  await run(guild, await client.application.fetch());
} catch (e) {
  console.error(`Failed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.destroy();
}
