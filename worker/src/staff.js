import { discord } from './api.js';

const ADMINISTRATOR = 1n << 3n, MANAGE_MESSAGES = 1n << 13n;

// Whether someone is in the server and is staff right now, by the same rule as isStaff in ui.js. Discord only
// sends someone's permissions along with a command, so here they are added up from their roles.
export async function standing(env, guildId, userId) {
  const [guild, member] = await Promise.all([
    discord(env, 'GET', `/guilds/${guildId}`),
    discord(env, 'GET', `/guilds/${guildId}/members/${userId}`).catch((e) => {
      if (e.status === 404) return null; // left the server
      throw e;
    }),
  ]);
  if (!member) return { member: false, staff: false };
  const staff = guild.owner_id === userId || guild.roles // the role with the server's own ID is @everyone
    .filter((r) => r.id === guildId || member.roles.includes(r.id))
    .some((r) => (BigInt(r.permissions) & (ADMINISTRATOR | MANAGE_MESSAGES)) !== 0n);
  return { member: true, staff };
}
