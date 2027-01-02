import { ApiError, discord } from './api.js';
import { pack } from './cards.js';
import { duo } from './duo.js';
import { saveFives } from './fives.js';
import { daily, gold } from './gold.js';
import { createGuess } from './guess.js';
import { hall } from './hall.js';
import { createHealth } from './health.js';
import { createLink } from './link.js';
import { lossCommand, suggestPlayers } from './losses.js';
import { createMembers } from './members.js';
import { lfg, partyButton } from './party.js';
import { profile } from './profile.js';
import { random } from './random.js';
import { weeklyRecap } from './reports.js';
import { createResults } from './results.js';
import { createShop } from './shop.js';
import { createStats } from './stats.js';
import { EPHEMERAL, GOLD, option, pick, post } from './ui.js';
import { isFromDiscord } from './verify.js';

// These must match the cron triggers in wrangler.jsonc. Any other one refreshes ranks.
const WEEKLY = '0 18 * * MON';
const RESULTS = '2-59/5 * * * *';
// With more cards than this, Ranked 5s games wait for the next run, to stay under 50 outgoing calls.
const BUSY = 10;

export function createApp(ids, champions, builds) {
  const health = createHealth(ids);
  const members = createMembers(ids);
  const results = createResults(ids, champions, members);
  const link = createLink(ids, members);
  const shop = createShop(ids, members);
  const guess = createGuess(ids, champions);
  const stats = createStats(ids, champions);

  async function announce(env, news) {
    for (const message of pack(news.filter(Boolean))) await say(env, message);
  }

  const say = (env, message) => discord(env, 'POST', `/channels/${ids.chatChannelId}/messages`, message);

  function scheduled(event, env) {
    if (event.cron === WEEKLY) {
      return health.watch(env, 'weekly', async () => {
        const { message, startNewWeek } = await weeklyRecap(env);
        if (message) await say(env, message);
        await startNewWeek();
      });
    }
    if (event.cron === RESULTS) {
      return health.watch(env, 'results', async (note) => {
        await health.checkChannels(env, note);
        const news = await results.report(env, note);
        await announce(env, news);
        if (news.length <= BUSY) await saveFives(env, note, ids, results.resultMessage);
      });
    }
    return health.watch(env, 'refresh', async (note) => announce(env, await members.refresh(env, note)));
  }

  function champ(i) {
    const wanted = option(i, 'class');
    const c = pick(wanted ? champions.filter((x) => x.tags.includes(wanted)) : champions);
    return post({ embeds: [{ title: `${c.name}, ${c.title}`, description: c.tags.join(' / '), color: GOLD,
      thumbnail: { url: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/champion/${c.id}.png` } }] });
  }

  // Everything that can answer straight away, without waiting for Riot.
  function quick(env, i, later) {
    if (i.type === 3) {
      const kind = i.data.custom_id.split(':')[0];
      if (kind === 'lfg') return partyButton(env, i, ids, later);
      return null;
    }
    if (i.type === 4) return i.data.name === 'guess' ? guess.suggest(env, i) : suggestPlayers(env, i);
    if (i.type !== 2) return null;
    const commands = { lfg, gold, daily, shop: shop.open, lossmessage: lossCommand, champ: () => champ(i), random: () => random(champions, builds),
      duo: () => duo(env, i, champions),
      profile: () => profile(env, i, ids, champions), hall: () => hall(env, champions) };
    return Object.hasOwn(commands, i.data.name) ? commands[i.data.name](env, i, ids) : null;
  }

  async function finish(env, interaction, work) {
    let reply;
    try {
      reply = await work();
    } catch (e) {
      console.error(e instanceof ApiError ? e.message : e);
      const riot = e.service === 'Riot';
      reply = { content: riot && [401, 403].includes(e.status)
        ? 'The Riot API key needs renewing. Please tell an admin.'
        : riot ? 'Riot is not responding right now. Try again in a couple of minutes.'
          : 'Something went wrong. Please try again.' };
    }
    // Fills in the "thinking" message, or changes the one with the button.
    await followUp(env, interaction, 'PATCH', '/messages/@original', { ...reply, allowed_mentions: { parse: [] } });
  }

  // Discord may not have registered our first answer yet, so try again.
  async function followUp(env, interaction, method, path, body) {
    for (let attempt = 1; ; attempt++) {
      try {
        await discord(env, method, `/webhooks/${ids.appId}/${interaction.token}${path}`, body);
        return;
      } catch (e) {
        console.error(`reply attempt ${attempt}: ${e.message}`);
        if (attempt === 3) return;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  return {
    async fetch(request, env, ctx) {
      if (new URL(request.url).pathname.startsWith('/api/')) return stats(request, env);
      if (request.method !== 'POST') return new Response('League leaderboard is running.');
      const body = await request.text();
      if (!await isFromDiscord(request, body, ids.publicKey)) return new Response('Bad signature', { status: 401 });
      const i = JSON.parse(body);
      if (i.type === 1) return Response.json({ type: 1 });

      const answer = (content) => Response.json({ type: 4, data: { content, flags: EPHEMERAL } });
      if (i.guild_id !== ids.guildId) return answer('This only works in the League server.');
      const userId = i.member.user.id;
      let work, edits = false;
      if (i.type === 2 && i.data.name === 'link') {
        work = () => link.startLink(env, userId, i.data.options[0].value);
      } else if (i.type === 2 && i.data.name === 'unlink') {
        work = () => link.unlink(env, userId, option(i, 'everything') === true);
      } else if (i.type === 2 && i.data.name === 'privacy') {
        work = () => link.setPrivacy(env, userId, i.data.options[0].value === 'hide');
      } else if (i.type === 2 && i.data.name === 'guess') {
        work = () => guess.play(env, i);
      } else if (i.type === 3 && i.data.custom_id === 'link:verify') {
        edits = true;
        work = () => link.verifyLink(env, userId);
      } else if (i.type === 3 && i.data.custom_id.startsWith('shop:')) {
        work = () => shop.choose(env, i);
      } else {
        try {
          const later = (message) => ctx.waitUntil(followUp(env, i, 'POST', '', message));
          return await quick(env, i, later) ?? answer('That is not available.');
        } catch (e) {
          console.error(e);
          return answer('Something went wrong. Please try again.');
        }
      }
      // Discord wants an answer within 3 seconds, so reply "thinking" and follow up.
      ctx.waitUntil(finish(env, i, work));
      // 6 says nothing yet, and lets us change the message that the button is on.
      return Response.json(edits ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } });
    },
    scheduled,
  };
}
