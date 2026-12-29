export const TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER', 'DIAMOND', 'EMERALD',
  'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'];
const DIVISIONS = ['I', 'II', 'III', 'IV'];
const APEX = 3; // Challenger, Grandmaster and Master have no divisions

export const title = (tier) => (tier ? tier[0] + tier.slice(1).toLowerCase() : 'Unranked');

export function compareRank(a, b) {
  return TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier)
    || DIVISIONS.indexOf(a.division) - DIVISIONS.indexOf(b.division)
    || b.lp - a.lp;
}

export function formatRank(m) {
  if (!m.tier) return 'Unranked';
  const division = TIERS.indexOf(m.tier) < APEX ? '' : ` ${m.division}`;
  return `${title(m.tier)}${division}, ${m.lp} LP`;
}

const bar = (rate) => '█'.repeat(Math.round(rate / 10)).padEnd(10, '░');
const DISCLAIMER = "This server isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.";
const SHOWN = 20;
export const V2 = 1 << 15; // Discord's layout-based messages

const text = (content) => ({ type: 10, content });
const line = { type: 14, divider: true, spacing: 1 };

// Shop titles by member ID.
export const titleNames = (ids, worn) => new Map(worn.flatMap((t) => {
  const item = ids.shop.find((s) => s.id === t.role_id);
  return item ? [[t.discord_id, item.name]] : [];
}));

// gains: LP this week by member ID. playing: IDs in a live game.
export function leaderboardMessage(members, { crests = {}, gains = new Map(), playing = new Set(), titles = new Map(), now = Date.now() } = {}) {
  const ranked = members.filter((m) => m.tier).sort(compareRank).slice(0, SHOWN);
  const stats = (m) => {
    const games = m.wins + m.losses;
    const lp = gains.get(m.discord_id);
    return {
      rate: games ? Math.round((m.wins / games) * 100) : 0,
      crest: crests[m.tier] ? `${crests[m.tier]} ` : '',
      gain: lp ? ` ${lp > 0 ? '▲' : '▼'}${Math.abs(lp)}` : '',
      live: playing.has(m.discord_id) ? ' 🔴' : '',
      title: titles.has(m.discord_id) ? `*${titles.get(m.discord_id)}*` : '',
    };
  };
  const podium = ['🥇', '🥈', '🥉'].map((medal, i) => {
    const m = ranked[i];
    if (!m) return text(`## ${medal} Unclaimed\n-# Could be you.`);
    const s = stats(m);
    return {
      type: 9,
      components: [text(`## ${medal} <@${m.discord_id}>${s.live}\n${s.title && `${s.title}\n`}${s.crest}**${formatRank(m)}**${s.gain}\n\`${bar(s.rate)}\` ${s.rate}% · ${m.wins}W ${m.losses}L`)],
      accessory: { type: 11, media: { url: m.avatar ?? 'https://cdn.discordapp.com/embed/avatars/0.png' } },
    };
  });
  const rest = ranked.slice(3).map((m, i) => {
    const s = stats(m);
    return `\`${String(i + 4).padStart(2)}\` ${s.crest}<@${m.discord_id}>${s.title && ` ${s.title}`} **${formatRank(m)}**${s.gain} · ${s.rate}%${s.live}`;
  });
  return {
    flags: V2,
    allowed_mentions: { parse: [] },
    components: [{
      type: 17,
      accent_color: 0xc8aa6e,
      components: [
        text('# 🏆 Solo/Duo Leaderboard'), line, ...podium, line,
        ...(rest.length ? [text(rest.join('\n')), line] : []),
        text(`**Want on the board?** Type \`/link\` in all-chat.\n-# ▲▼ LP this week · 🔴 in game now · Updated <t:${Math.floor(now / 1000)}:R>\n-# ${DISCLAIMER}`),
      ],
    }],
  };
}
