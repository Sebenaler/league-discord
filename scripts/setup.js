import { pathToFileURL } from 'node:url';
import {
  AutoModerationActionType, AutoModerationRuleEventType,
  AutoModerationRuleKeywordPresetType, AutoModerationRuleTriggerType,
  ChannelType, Client, GatewayIntentBits, GuildDefaultMessageNotifications,
  GuildOnboardingMode, GuildOnboardingPromptType, GuildVerificationLevel,
  PermissionFlagsBits as P,
} from 'discord.js';
import * as config from '../server.config.js';
import { isSafeRole, onboardingMessage, rulesMessage } from './lib.js';

const REASON = 'League server setup';

export function preview() {
  const lines = [];
  for (const c of config.categories) {
    lines.push(`\n${c.name}${c.readOnly ? '  (read-only)' : ''}${c.staffOnly ? '  (staff only)' : ''}`);
    for (const t of c.text ?? []) lines.push(`  # ${t.name}`);
    for (const v of c.voice ?? []) lines.push(`  🔊 ${v.name}${v.limit ? ` [${v.limit}]` : ''}`);
  }
  const names = (l) => l.map((r) => r.name).join(', ');
  lines.push('', `Staff: ${config.staffRole.name}`, `Ranks: ${names(config.ranks)}`,
    `Lanes: ${names(config.lanes)}`, `Pings: ${config.lfgRole.name}`);
  return lines.join('\n');
}

async function setupRoles(guild) {
  await guild.roles.fetch();
  const wanted = [
    { ...config.staffRole, hoist: true },
    ...config.ranks.map((r) => ({ ...r, hoist: true })),
    ...config.lanes,
    config.lfgRole,
    ...config.shop,
  ];
  const roles = {};
  for (const w of wanted) {
    let role = guild.roles.cache.find((r) => r.name === w.name && !r.managed);
    if (!role) {
      role = await guild.roles.create({
        name: w.name,
        colors: { primaryColor: w.color ?? 0 },
        hoist: w.hoist ?? false,
        permissions: w.permissions ?? [],
        mentionable: w.mentionable ?? false,
        reason: REASON,
      });
      console.log(`+ role ${w.name}`);
    }
    roles[w.name] = role;
  }
  return roles;
}

function overwrites(category, guild, staff, me) {
  if (!category.readOnly && !category.staffOnly) return [];
  const post = [P.ViewChannel, P.SendMessages];
  return [
    category.staffOnly
      ? { id: guild.roles.everyone.id, deny: [P.ViewChannel] }
      : { id: guild.roles.everyone.id,
          deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
    { id: staff.id, allow: post },
    { id: me.id, allow: post },
  ];
}

async function setupChannels(guild, staff, me) {
  await guild.channels.fetch();
  const channels = {};
  const ensure = async (name, type, options) => {
    let channel = guild.channels.cache.find((c) => c.name === name && c.type === type);
    if (!channel) {
      channel = await guild.channels.create({ name, type, reason: REASON, ...options });
      console.log(`+ channel ${name}`);
    }
    return channel;
  };
  for (const c of config.categories) {
    const permissionOverwrites = overwrites(c, guild, staff, me);
    const parent = await ensure(c.name, ChannelType.GuildCategory, { permissionOverwrites });
    for (const t of c.text ?? []) {
      channels[t.name] = await ensure(t.name, ChannelType.GuildText,
        { parent: parent.id, topic: t.topic, permissionOverwrites });
    }
    for (const v of c.voice ?? []) {
      await ensure(v.name, ChannelType.GuildVoice,
        { parent: parent.id, userLimit: v.limit ?? 0, permissionOverwrites });
    }
  }
  return channels;
}

// Hides retired channels without deleting their messages.
async function archiveChannels(guild, staff, me) {
  const isArchive = (c) => c.type === ChannelType.GuildCategory && c.name === config.archiveCategory;
  let archive = guild.channels.cache.find(isArchive);
  const moving = [...guild.channels.cache.filter((c) => c.type === ChannelType.GuildText &&
    config.archived.includes(c.name) && (!archive || c.parentId !== archive.id)).values()];
  if (!moving.length) return;
  archive ??= await guild.channels.create({ name: config.archiveCategory, type: ChannelType.GuildCategory,
    permissionOverwrites: overwrites({ staffOnly: true }, guild, staff, me), reason: REASON });
  // Discord will not hide a channel while new members are shown it by default.
  if (guild.features.includes('COMMUNITY') && (await guild.fetchOnboarding()).enabled) {
    const gone = new Set(moving.map((c) => c.id));
    await guild.editOnboarding({ defaultChannels: publicChannels(guild).filter((id) => !gone.has(id)), reason: REASON });
  }
  if (moving.some((c) => c.id === guild.systemChannelId)) {
    const chat = guild.channels.cache.find((c) => c.name === config.chatChannel && c.type === ChannelType.GuildText);
    await guild.setSystemChannel(chat.id, REASON);
    console.log(`> join messages now go to ${chat.name}`);
  }
  for (const c of moving) {
    await c.setParent(archive.id, { lockPermissions: true, reason: REASON });
    console.log(`> archived ${c.name}`);
  }
}

// Posts the message once, then edits it on later runs.
async function upsertMessage(channel, botId, payload) {
  const recent = await channel.messages.fetch({ limit: 50 });
  const mine = recent.find((m) => m.author.id === botId);
  if (mine) await mine.edit(payload);
  else await channel.send(payload);
}

async function setupSafety(guild, staff) {
  const everyone = guild.roles.everyone;
  if (everyone.permissions.has(P.MentionEveryone)) {
    await everyone.setPermissions(everyone.permissions.remove(P.MentionEveryone), REASON);
    console.log('+ members can no longer ping @everyone');
  }
  if (guild.verificationLevel < GuildVerificationLevel.Medium) {
    await guild.setVerificationLevel(GuildVerificationLevel.Medium, REASON);
    console.log('+ verification level set to Medium');
  }
  if (guild.defaultMessageNotifications !== GuildDefaultMessageNotifications.OnlyMentions) {
    await guild.setDefaultMessageNotifications(GuildDefaultMessageNotifications.OnlyMentions, REASON);
    console.log('+ default notifications set to mentions only');
  }

  const T = AutoModerationRuleTriggerType;
  const Preset = AutoModerationRuleKeywordPresetType;
  const existing = await guild.autoModerationRules.fetch();
  const wanted = [
    { name: 'Block spam', triggerType: T.Spam },
    { name: 'Block slurs and sexual content', triggerType: T.KeywordPreset,
      triggerMetadata: { presets: [Preset.Slurs, Preset.SexualContent] } },
    { name: 'Block mass mentions', triggerType: T.MentionSpam,
      triggerMetadata: { mentionTotalLimit: 6 } },
    { name: 'Block server invites', triggerType: T.Keyword,
      triggerMetadata: { keywordFilter: ['*discord.gg/*', '*discord.com/invite/*'] } },
  ];
  for (const rule of wanted) {
    // Discord allows many keyword rules but only one of each other type.
    if (existing.some((r) => r.name === rule.name ||
      (rule.triggerType !== T.Keyword && r.triggerType === rule.triggerType))) continue;
    try {
      await guild.autoModerationRules.create({
        ...rule,
        eventType: AutoModerationRuleEventType.MessageSend,
        actions: [{ type: AutoModerationActionType.BlockMessage }],
        exemptRoles: [staff.id],
        enabled: true,
        reason: REASON,
      });
      console.log(`+ AutoMod: ${rule.name}`);
    } catch (e) {
      console.warn(`! AutoMod rule "${rule.name}" failed: ${e.message}`);
    }
  }
}

// Every text and voice channel that members can see. New members do not see
// channels missing from this list until they opt in to them.
export function publicChannels(guild) {
  const types = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice];
  return guild.channels.cache
    .filter((c) => types.includes(c.type) &&
      c.permissionsFor(guild.roles.everyone).has(P.ViewChannel))
    .map((c) => c.id);
}

// Discord's own role picker, which works without the bot running.
// Returns true if members can use it.
async function setupOnboarding(guild, roles) {
  if (!guild.features.includes('COMMUNITY')) {
    console.warn('! Role picker skipped: turn on Community in Server Settings > Enable Community, then run this again.');
    return false;
  }
  const current = await guild.fetchOnboarding();
  if (current.prompts.size) {
    console.log('= onboarding already has questions, leaving it alone');
    return current.enabled;
  }
  const prompt = (title, list, singleSelect) => ({
    title, singleSelect, required: false, inOnboarding: true,
    type: GuildOnboardingPromptType.MultipleChoice,
    options: list.map((o) => ({
      title: o.name, description: null, emoji: o.emoji,
      roles: [roles[o.name].id], channels: [],
    })),
  });
  await guild.editOnboarding({
    enabled: true,
    mode: GuildOnboardingMode.OnboardingDefault,
    defaultChannels: publicChannels(guild),
    prompts: [
      ...(config.verifiedRanks ? [] : [prompt('What is your rank?', config.ranks, true)]),
      prompt('Which lanes do you play?', config.lanes, false),
      prompt('Want a ping when someone needs a player?',
        [{ ...config.lfgRole, emoji: '🔔' }], true),
    ],
    reason: REASON,
  });
  console.log('+ role picker (Channels & Roles)');
  return true;
}

export async function setup(guild) {
  const me = await guild.members.fetchMe();
  const roles = await setupRoles(guild);
  for (const r of [...config.ranks, ...config.lanes, config.lfgRole, ...config.shop]) {
    if (!isSafeRole(roles[r.name])) throw new Error(`Role "${r.name}" has moderator permissions, so members must not pick it. Remove them first.`);
  }
  const staff = roles[config.staffRole.name];
  const channels = await setupChannels(guild, staff, me);
  await archiveChannels(guild, staff, me);
  await setupSafety(guild, staff);
  await upsertMessage(channels[config.rulesChannel], me.id, rulesMessage());
  if (await setupOnboarding(guild, roles)) {
    await upsertMessage(channels[config.rolesChannel], me.id, onboardingMessage());
  }
}

async function main() {
  if (process.argv.includes('--preview')) return console.log(preview());
  const { DISCORD_TOKEN, GUILD_ID } = process.env;
  if (!DISCORD_TOKEN || !GUILD_ID) throw new Error('Fill in DISCORD_TOKEN and GUILD_ID in .env first.');
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  try {
    const ready = new Promise((resolve) => client.once('clientReady', resolve));
    await client.login(DISCORD_TOKEN);
    await ready;
    const guild = await client.guilds.fetch(GUILD_ID);
    console.log(`Setting up ${guild.name}...`);
    await setup(guild);
    console.log('Done.');
  } finally {
    await client.destroy();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(`Setup failed: ${e.message}`);
    process.exitCode = 1;
  });
}
