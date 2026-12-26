import { EmbedBuilder, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import * as config from '../server.config.js';

export const GOLD = 0xc8aa6e;

// Self-service must never hand out power, even if a role gets edited later.
const HARMLESS = new PermissionsBitField([
  P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.Connect, P.Speak,
  P.AddReactions, P.EmbedLinks, P.AttachFiles, P.UseExternalEmojis, P.Stream,
  P.UseVAD, P.ChangeNickname, P.UseApplicationCommands,
]);
export const isSafeRole = (role) =>
  (role.permissions.bitfield & ~HARMLESS.bitfield) === 0n;

export function rulesMessage() {
  return {
    embeds: [new EmbedBuilder()
      .setColor(GOLD)
      .setTitle('Welcome, Summoner')
      .setDescription(config.rules.map((r, i) => `${i + 1}. ${r}`).join('\n\n'))],
  };
}

// <id:customize> links to Channels & Roles.
export function onboardingMessage() {
  return {
    embeds: [new EmbedBuilder().setColor(GOLD).setTitle('Lock in your roles')
      .setDescription(!config.verifiedRanks ? 'Pick your rank, lanes and pings in <id:customize>.'
        : 'Pick your lanes and pings in <id:customize>. Type `/link` in all-chat to get your rank from Riot.')],
    components: [],
  };
}
