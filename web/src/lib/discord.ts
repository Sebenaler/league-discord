export type DiscordMember = { id: string; name: string };

// Discord only answers this for servers the signed-in person belongs to,
// so getting a profile back is the proof that they are a member.
export async function getServerMember(accessToken: string, serverId: string): Promise<DiscordMember | null> {
  const res = await fetch(`https://discord.com/api/v10/users/@me/guilds/${serverId}/member`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    if (res.status !== 404) console.error(`Discord returned ${res.status} for a server member`);
    return null;
  }
  const { nick, user } = await res.json();
  return { id: user.id, name: nick ?? user.global_name ?? user.username };
}
