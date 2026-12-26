import assert from 'node:assert/strict';
import test from 'node:test';
import { ChannelType, Collection, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import * as config from '../server.config.js';
import { isSafeRole, onboardingMessage, rulesMessage } from '../scripts/lib.js';
import { setup } from '../scripts/setup.js';

test('panels pass discord.js validation', () => {
  for (const m of [rulesMessage(), onboardingMessage()]) m.embeds.forEach((e) => e.toJSON());
});

test('roles with power are never self-assignable', () => {
  assert.equal(isSafeRole({ permissions: new PermissionsBitField(0n) }), true);
  assert.equal(isSafeRole({ permissions: new PermissionsBitField(P.BanMembers) }), false);
});

function fakeGuild() {
  let id = 0;
  const calls = [];
  const everyone = {
    id: 'everyone', permissions: new PermissionsBitField(P.MentionEveryone),
    async setPermissions(p) { this.permissions = new PermissionsBitField(p); },
  };
  const store = (make) => {
    const cache = new Collection();
    return { cache, fetch: async () => cache, create: async (o) => {
      const x = make({ ...o, id: String(++id) });
      cache.set(x.id, x); calls.push(x); return x;
    } };
  };
  const guild = {
    features: ['COMMUNITY'], onboarding: null,
    fetchOnboarding: async () => ({ enabled: !!guild.onboarding, prompts: { size: guild.onboarding?.prompts.length ?? 0 } }),
    async editOnboarding(o) { this.onboarding = { ...this.onboarding, ...o }; },
    calls, verificationLevel: 0, defaultMessageNotifications: 0,
    members: { fetchMe: async () => ({ id: 'bot' }) },
    roles: { ...store((o) => ({ ...o, managed: false, permissions: new PermissionsBitField(o.permissions) })), everyone, setPositions: async () => {} },
    channels: store((o) => {
      const sent = new Collection();
      const hidden = o.permissionOverwrites?.some((w) => w.deny?.includes(P.ViewChannel));
      return { ...o, sent, parentId: o.parent, async setParent(p, x) { this.parentId = p; this.locked = x.lockPermissions; }, permissionsFor: () => new PermissionsBitField(hidden ? 0n : P.ViewChannel), messages: { fetch: async () => sent },
        send: async (m) => sent.set(String(sent.size), { ...m, author: { id: 'bot' }, edit: async () => {} }) };
    }),
    autoModerationRules: store((o) => o),
    async setVerificationLevel(v) { this.verificationLevel = v; },
    async setDefaultMessageNotifications(v) { this.defaultMessageNotifications = v; },
  };
  return guild;
}

test('setup builds everything once, and a second run adds nothing', async () => {
  const guild = fakeGuild();
  await setup(guild);
  const first = guild.calls.length;
  await setup(guild);
  assert.equal(guild.calls.length, first);
  assert.equal(guild.roles.everyone.permissions.has(P.MentionEveryone), false);
  const named = (n) => guild.channels.cache.find((c) => c.name === n);
  assert.equal(named(config.rulesChannel).sent.size, 1);
  assert.equal(named(config.rolesChannel).sent.size, 1);
  for (const c of guild.channels.cache.filter((x) => x.type === ChannelType.GuildText).values()) {
    assert.match(c.name, /^[a-z0-9-]+$/); // Discord rewrites other names, which would cause duplicates
  }
  assert.deepEqual(named('staff-chat').permissionOverwrites[0], { id: 'everyone', deny: [P.ViewChannel] });
});

test('setup uses onboarding and hides staff channels from it', async () => {
  const guild = fakeGuild();
  await setup(guild);
  const named = (n) => guild.channels.cache.find((c) => c.name === n);
  assert.equal(guild.onboarding.prompts.length, config.verifiedRanks ? 2 : 3);
  assert.ok(guild.onboarding.defaultChannels.length >= 7);
  assert.ok(!guild.onboarding.defaultChannels.includes(named('staff-chat').id));
  assert.ok(!guild.onboarding.defaultChannels.includes(named('Staff Voice').id));
  assert.ok(guild.onboarding.defaultChannels.includes(named('The Fountain').id));
  assert.equal(named(config.rolesChannel).sent.size, 1);
  const before = guild.onboarding;
  await setup(guild);
  assert.equal(guild.onboarding, before);
});

test('setup still works before Community is on', async () => {
  const guild = fakeGuild();
  guild.features = [];
  await setup(guild);
  assert.equal(guild.onboarding, null);
});

test('archiving hides retired channels and keeps them', async () => {
  const guild = fakeGuild();
  const old = await guild.channels.create({ name: 'patch-talk', type: ChannelType.GuildText });
  await setup(guild);
  const archive = guild.channels.cache.find((c) => c.name === config.archiveCategory);
  assert.equal(old.parentId, archive.id);
  assert.equal(old.locked, true);
  assert.deepEqual(archive.permissionOverwrites[0], { id: 'everyone', deny: [P.ViewChannel] });
});
