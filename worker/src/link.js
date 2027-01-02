import { forgetOnSite, getAccount, getSoloRank, getSummoner } from './api.js';
import { formatRank } from './ranks.js';
import { weekStart } from './reports.js';
import { button, GREEN, row, TEAL } from './ui.js';

const LINK_MINUTES = 30;
const COOLDOWN = 20_000;
const STARTER_ICONS = 29; // icons 0-28 are owned by every account
const plain = (riotId) => riotId.replace(/([\\*_~`|])/g, '\\$1'); // stops a name acting as formatting

// Proves account ownership by asking for a specific profile icon.
export function createLink(ids, { syncRole, forget, forgetExtras, postLeaderboard }) {
  // What to do next. Verify edits this same message, so `content` is where its answer shows.
  const steps = (riotId, icon, content = '') => ({
    content,
    embeds: [{
      title: 'Prove this account is yours',
      color: TEAL,
      description: `1. In the League client, change your profile icon to the one shown here.\n2. Press **Verify** within ${LINK_MINUTES} minutes.\n\nIt is a free starter icon. You can change back afterwards.\n\nLinking shows your rank, Solo/Duo results and Ranked 5s games to this server, and the bot saves your daily rank and the stats from those games. Use \`/privacy\` to hide your results, or \`/unlink\` to stop and delete them.`,
      thumbnail: { url: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/profileicon/${icon}.png` },
      fields: [{ name: 'Account', value: plain(riotId) }],
    }],
    components: [row(button('link:verify', 'Verify', GREEN))],
  });

  async function startLink(env, userId, input) {
    const match = /^\s*([^#]{3,16}?)\s*#\s*([^#\s]{3,5})\s*$/u.exec(input);
    if (!match) return { content: 'That does not look like a Riot ID. Use the format `Name#NA1`.' };
    // expires_at is a fixed time after the last request, so it doubles as a cooldown.
    // Saved before asking Riot, so wrong names cannot be sent quickly to use up the Riot key's limit.
    // It replaces any earlier request, and cannot be verified until the real one is saved below.
    const expires = Date.now() + LINK_MINUTES * 60_000;
    const { meta } = await env.DB.prepare(`INSERT INTO pending VALUES (?, '', '', -1, ?) ON CONFLICT (discord_id) DO UPDATE
      SET puuid = '', riot_id = '', icon = -1, expires_at = excluded.expires_at WHERE expires_at <= ?`)
      .bind(userId, expires, expires - COOLDOWN).run();
    if (!meta.changes) {
      return { content: 'You just did that. Wait a few seconds and try again.' };
    }
    let account, summoner;
    try {
      account = await getAccount(env, match[1], match[2]);
      summoner = await getSummoner(env, account.puuid);
    } catch (e) {
      if (e.status === 404) return { content: 'No NA League account has that Riot ID. Check the spelling and the tag.' };
      throw e;
    }
    let icon = Math.floor(Math.random() * (STARTER_ICONS - 1));
    if (icon >= summoner.profileIconId) icon++; // never the one already in use
    const riotId = `${account.gameName}#${account.tagLine}`;
    await env.DB.prepare('INSERT OR REPLACE INTO pending VALUES (?, ?, ?, ?, ?)')
      .bind(userId, account.puuid, riotId, icon, Date.now() + LINK_MINUTES * 60_000).run();
    return steps(riotId, icon);
  }

  // Replaces the steps and the button, because there is nothing left to press.
  const done = (content) => ({ content, embeds: [], components: [] });

  async function verifyLink(env, userId) {
    const p = await env.DB.prepare('SELECT * FROM pending WHERE discord_id = ?').bind(userId).first();
    if (!p) { // pressed twice: the first press linked it and deleted the request
      const m = await env.DB.prepare('SELECT riot_id FROM members WHERE discord_id = ?').bind(userId).first();
      if (m) return done(`✅ **Linked!** Your account is **${plain(m.riot_id)}**. You can change your icon back now.`);
    }
    if (!p?.puuid || p.expires_at < Date.now()) return done('This link request expired. Use `/link` again.');
    const { profileIconId } = await getSummoner(env, p.puuid);
    if (profileIconId !== p.icon) {
      // The time makes each answer look different, so pressing again never seems to do nothing. The steps are sent
      // again too, in case this is an older message that shows a different icon.
      const now = Math.floor(Date.now() / 1000);
      return steps(p.riot_id, p.icon, `⏳ **Riot still shows your old icon.** It can take a few minutes to update. Check that yours matches the one below, then press **Verify** again.\n-# Last checked <t:${now}:T>. This request ends <t:${Math.floor(p.expires_at / 1000)}:R>.`);
    }
    const rank = await getSoloRank(env, p.puuid);
    const old = await env.DB.prepare('SELECT discord_id FROM members WHERE puuid = ? AND discord_id != ?')
      .bind(p.puuid, userId).first();
    await env.DB.batch([
      // Saved games, awards and rank history go if the member had another account, or the account had another member.
      ...['games', 'awards', 'rank_days', 'games_5s', 'fives'].map((table) => env.DB
        .prepare(`DELETE FROM ${table} WHERE discord_id IN (SELECT discord_id FROM members WHERE (puuid = ?) != (discord_id = ?))`)
        .bind(p.puuid, userId)),
      env.DB.prepare('DELETE FROM members WHERE puuid = ? OR discord_id = ?').bind(p.puuid, userId),
      env.DB.prepare('INSERT INTO members (discord_id, puuid, riot_id, tier, division, lp, wins, losses, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(userId, p.puuid, p.riot_id,
        rank.tier, rank.division, rank.lp, rank.wins, rank.losses, Date.now()),
      env.DB.prepare('DELETE FROM pending WHERE discord_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM week_start WHERE discord_id = ?').bind(userId),
      weekStart(env, userId, rank),
    ]);
    if (old) await syncRole(env, old.discord_id, undefined).catch((e) => console.error(e.message));
    const avatar = await syncRole(env, userId, rank.tier);
    await env.DB.prepare('UPDATE members SET avatar = ? WHERE discord_id = ?').bind(avatar, userId).run();
    await postLeaderboard(env).catch((e) => console.error(e.message));
    return done(`✅ **Linked!** Your Solo/Duo rank is **${formatRank(rank)}**. You can change your icon back now.`);
  }

  async function unlink(env, userId, everything) {
    const linked = await env.DB.prepare('SELECT 1 FROM members WHERE discord_id = ?').bind(userId).first();
    if (!linked && !everything) {
      return { content: 'You do not have a linked account. To delete your gold, guesses and parties too, choose `everything: True`.' };
    }
    if (linked) await syncRole(env, userId, undefined);
    await forget(env, userId);
    if (everything) await forgetExtras(env, userId);
    if (linked) await postLeaderboard(env).catch((e) => console.error(e.message));
    const extras = everything ? ' Your gold, guesses, shop roles and parties are gone too.' : '';
    const site = everything && env.SITE_URL ? await forgetOnSite(env, userId).then(
      () => ' So is everything you wrote on the website.',
      (e) => {
        console.error(e.message);
        return ' **What you wrote on the website could not be deleted.** Please run this again in a few minutes.';
      },
    ) : '';
    return { content: `Done. Your stored League data and rank role are gone.${extras}${site} Messages already posted in the server stay there.` };
  }

  async function setPrivacy(env, userId, hide) {
    if (!hide) {
      await env.DB.prepare('DELETE FROM hide_live WHERE discord_id = ?').bind(userId).run();
      return { content: 'Your results will be shown from now on.' };
    }
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO hide_live VALUES (?)').bind(userId),
      // Otherwise a later streak could give away how hidden games went.
      env.DB.prepare('DELETE FROM streaks WHERE discord_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM due WHERE discord_id = ?').bind(userId),
      // Starts again when they show their results, so games played while hidden are never saved.
      env.DB.prepare('DELETE FROM fives WHERE discord_id = ?').bind(userId),
    ]);
    return { content: 'Your results are hidden, and the bot no longer looks up your games. That also means they do not earn gold. Stats and rank history saved earlier are hidden too, and `/unlink` deletes them. Your rank, leaderboard place and rank alerts still show.' };
  }

  return { startLink, verifyLink, unlink, setPrivacy };
}
