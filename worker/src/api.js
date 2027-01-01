export class ApiError extends Error {
  constructor(service, status, path, detail) {
    super(`${service} returned ${status} for ${path}: ${detail}`);
    this.service = service;
    this.status = status;
  }
}

async function call(service, url, init, label) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new ApiError(service, res.status, label, detail);
  }
  return res.status === 204 ? null : res.json();
}

const riot = (env, host, path, label) =>
  call('Riot', `https://${host}.api.riotgames.com${path}`,
    { headers: { 'X-Riot-Token': env.RIOT_API_KEY } }, label);

// NA. For another region change na1, and americas if it is outside the Americas.
export const getAccount = (env, name, tag) => riot(env, 'americas',
  `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, 'account');
export const getSummoner = (env, puuid) => riot(env, 'na1',
  `/lol/summoner/v4/summoners/by-puuid/${puuid}`, 'summoner');

export async function getSoloRank(env, puuid) {
  const entries = await riot(env, 'na1', `/lol/league/v4/entries/by-puuid/${puuid}`, 'rank');
  const e = entries.find((x) => x.queueType === 'RANKED_SOLO_5x5');
  const five = entries.find((x) => x.queueType === 'RANKED_PREMADE_5x5');
  return {
    ...(e ? { tier: e.tier, division: e.rank, lp: e.leaguePoints, wins: e.wins, losses: e.losses }
      : { tier: null, division: null, lp: 0, wins: 0, losses: 0 }),
    fives: five ? five.wins + five.losses : 0, // Ranked 5s games this season
  };
}

const orNull = (promise, ...statuses) => promise.catch((e) => {
  if (statuses.includes(e.status)) return null;
  throw e;
});
// Newest first. 400: ID from an old API key, which the rank refresh repairs.
const SOLO_DUO = 420;
export const RANKED_5S = 710; // not in Riot's public list of queues, so taken from real games
export const getMatchIds = (env, puuid, since, queue = SOLO_DUO) => orNull(riot(env, 'americas',
  `/lol/match/v5/matches/by-puuid/${puuid}/ids?queue=${queue}&count=5&startTime=${Math.max(0, Math.floor(since / 1000) - 2 * 3600)}`, 'match list'), 400, 404);
export const getMatch = (env, id) => orNull(riot(env, 'americas', `/lol/match/v5/matches/${id}`, 'match'), 404);
// Null if they are not in a game. 400: as above.
export const getLiveGame = (env, puuid) => orNull(riot(env, 'na1',
  `/lol/spectator/v5/active-games/by-summoner/${puuid}`, 'live game'), 400, 404);

// Deletes someone's comments and anything else they made on the website.
export const forgetOnSite = (env, discordId) => call('Website', new URL(`/api/members/${discordId}`, env.SITE_URL),
  { method: 'DELETE', headers: { Authorization: `Bearer ${env.STATS_KEY}` } }, 'forget');

export const discord = (env, method, path, body) =>
  call('Discord', `https://discord.com/api/v10${path}`, {
    method,
    headers: {
      // Interaction replies are authorized by the token in their URL.
      ...(path.startsWith('/webhooks/') ? {} : { Authorization: `Bot ${env.DISCORD_TOKEN}` }),
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://discord.com, 1.0)',
    },
    body: body && JSON.stringify(body),
  }, path.startsWith('/webhooks/') ? 'interaction reply' : path);
