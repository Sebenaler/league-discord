# League Discord

[![Test](https://github.com/Sebenaler/league-discord/actions/workflows/test.yml/badge.svg)](https://github.com/Sebenaler/league-discord/actions/workflows/test.yml)

A League of Legends Discord server defined in code, with a bot that tracks its members' ranked
Solo/Duo climb. The bot is a Cloudflare Worker, so there is no server to run and it fits in
Cloudflare's free plan.

## What it does

- **Verified ranks.** `/link` proves you own a Riot account by asking you to switch to a specific
  profile icon. Your rank role then follows your real rank.
- **Leaderboard.** One message that redraws itself with a podium, rank crests, win rates and LP
  gained this week.
- **Match results.** Posts each finished Solo/Duo game with the score and LP change. Ranked 5s games are posted
  too, without LP, and do not count toward gold, streaks, records or duos.
- **Alert cards and a weekly recap.** Promotions, tier drops, climbing past another member, win and loss streaks,
  biggest climb and most games.
- **Weekly awards.** The recap also hands out Most Deaths, Ward Hater, CS Goblin and Carried by
  Friends. Winners wear the award by their name until the next recap. It takes at least 3 saved games
  that week, or 2 wins with a friend for Carried by Friends.
- **Hall of Fame and Hall of Shame.** `/hall` shows the server's records, such as most kills and worst
  KDA. Chat gets a card when one is broken. Hidden and unlinked members hold no records.
- **Custom loss messages.** Staff use `/lossmessage add` to write messages for a player, and the bot
  posts a random one in chat when they lose a Solo/Duo game. Messages can use `{player}`,
  `{champion}`, `{kda}`, `{deaths}` and `{streak}`. The player must have linked their account.
- **Duo stats.** `/duo` with a friend shows your games, win rate, LP and best champions on the same
  team, with a verdict. On its own it lists the server's best duos.
- **Profiles.** `/profile` shows your card, or another member's: rank, LP this week, streak, last 10 games
  and most played champions. Games count from when the bot started saving them.
- **Rank history.** The bot saves each member's rank once a day and keeps it for a year, ready for the
  website to chart.
- **Community commands.** `/lfg` parties with Join buttons, `/champ`, `/random` for a champion with a
  wacky build, and pretend gold earned from ranked games and `/daily`, to spend in `/shop` on titles, double
  gold and roasts.
- **Guess the Champion.** `/guess` is a daily puzzle with one mystery champion for everyone, six guesses
  and a clue after each. Solving it sooner pays more gold.
- **Server as code.** Channels, roles, permissions, AutoMod and onboarding are built from
  [`server.config.js`](server.config.js).

## How it works

```mermaid
flowchart LR
  M[Members] <--> D[Discord]
  D -- signed commands --> W[Cloudflare Worker]
  T[Timers] --> W
  W -- messages, roles --> D
  W <--> R[Riot API]
  W <--> DB[(D1 database)]
  S[Website] -- secret key --> W
```

The bot has no always-on connection. It wakes for a command or a timer, then stops.

| Timer | Work |
|---|---|
| Every 5 minutes | Refresh 10 members' ranks and roles, then redraw the leaderboard |
| 2 minutes later | Look up and post the games of anyone whose wins or losses went up |
| Mondays, 18:00 UTC | Post the weekly recap |

### Problems worth a look

- **Staying within 50 outgoing calls per run.** That is the free plan's limit, so members are
  checked in rotation, longest wait first. Tests simulate the busiest run and fail if it goes over.
  ([`results.js`](worker/src/results.js), [`members.js`](worker/src/members.js))
- **Two people clicking at once.** A party is saved only if nobody changed it in the meantime;
  otherwise the click is tried again on the new version. ([`party.js`](worker/src/party.js))
- **Never announcing twice.** A game is recorded before it is posted, and only the refresh that saw
  the old rank announces a change, even when two timers overlap.
- **Not repeating rank news.** Winning and losing around a border would announce the same promotion
  again and again, so only new highs are posted, plus the first tier drop after each one. A long fall
  lowers the high, so a comeback counts. ([`reports.js`](worker/src/reports.js))
- **Finding games without watching for them.** The rank refresh notices when someone's win or loss
  total moves, so the bot only looks up matches that exist. If two games finished at once, it leaves
  the LP change out rather than show a wrong number.
- **Streaks that survive missed games.** The bot compares season totals instead of only counting games
  it saw, and starts again if it cannot tell the order. ([`streaks.js`](worker/src/streaks.js))
- **Noticing silence.** Cloudflare can stop a run before it reports an error, so the two frequent
  timers also check on each other. Staff are told once when something breaks and once when it is
  fixed. ([`health.js`](worker/src/health.js))

### Security

- Every request must carry a valid, recent Discord signature. ([`verify.js`](worker/src/verify.js))
- Tokens live in Cloudflare secrets and a local `.env` that Git ignores.
- The stats API only reads, and answers nobody without its key. It leaves out hidden results.
  ([`stats.js`](worker/src/stats.js))
- Roles members can get for themselves are checked for moderator permissions during setup.
- Bot messages cannot ping anyone unless the code names who, and `/lfg` notes cannot contain links.
- `/privacy` hides a member's results. The bot then stops looking up their games and saving
  their rank history, and leaves what it saved earlier out of everything it shows.
- `/unlink` deletes a member's stored League data, including rank history, stats from their games and
  loss messages written for them. With `everything: True` it also deletes their gold, guesses, shop roles,
  parties and what they wrote on the website. Messages already posted stay in Discord. Linking a different account deletes the old one's
  games and rank history.

## Project layout

| Path | Purpose |
|---|---|
| `server.config.js` | The server's design: channels, roles, rules and shop titles |
| `scripts/setup.js` | Builds the server from the design. Safe to run again |
| `scripts/connect.js` | Links the Worker to Discord |
| `scripts/builds.js` | Saves the items `/random` uses. Run it after a new patch and commit `worker/src/builds.json` |
| `worker/` | The bot and its database schema |
| [`web/`](web) | The companion website, in progress |
| `test/`, `worker/test/` | Tests, run against fake Discord and Riot APIs and a real SQLite database |

Run the tests with `npm ci` and `npm test`. They need no accounts or keys.

## Set up your own

You need Node 22.19 or newer, a free Cloudflare account and a Riot API key.

**Create the bot**

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an
   application. Under **Bot**, reset and copy the token.
2. Invite it with this link, using your Application ID in place of `APP_ID`:

   `https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot+applications.commands&permissions=1220039371958`

3. Run `npm ci` and `cp .env.example .env`, then fill in `.env`.

**Build the server**

4. Run `npm run preview` to see the layout, then `npm run setup`.
5. In Discord, turn on Community in Server Settings, then run `npm run setup` again.

**Deploy the bot**

6. Run `cp worker/wrangler.example.jsonc worker/wrangler.jsonc` and `npx wrangler login`.
7. Run `npx wrangler d1 create league-leaderboard` and paste the database ID it prints into
   `worker/wrangler.jsonc`.
8. Run `npm run prepare-worker` and `npm run deploy`.
9. From `worker/`, run `npx wrangler d1 execute league-leaderboard --remote --file schema.sql`,
   `npx wrangler secret put DISCORD_TOKEN` and `npx wrangler secret put RIOT_API_KEY`.
10. Run `npm run activate -- https://YOUR-WORKER-URL`.

**Limit the bot's permissions**

Setup needs more power than the running bot. When it is done, go to Server Settings > Roles:

1. Turn off everything on the bot's role except View Channels, Send Messages, Embed Links, Use External Emojis and
   Manage Roles.
2. Drag every role with moderator or administrator permissions above the bot's role. The bot can give out any role
   below its own, so otherwise a stolen token could still make someone an administrator. Keep the bot's role above the
   rank and shop title roles.

Turn the permissions back on before running setup again.

Setup never deletes anything. It does change three server-wide settings: members cannot ping
@everyone, verification is at least Medium, and notifications default to mentions only. It is set up
for NA; other regions need the two hosts in [`api.js`](worker/src/api.js) changed.

**Update the bot**

Update the database before deploying new code. From `worker/`, run the `d1 execute` command from step
9 again. It only adds tables that are missing, so it is safe to repeat. Then run `npm run deploy`, or
merge to `main` if automatic deploys are on.

**Automatic deploys**

Merging to `main` can deploy the bot once the tests pass. To set it up:

1. In GitHub, go to Settings > Environments. Create `production` and let only `main` deploy to it.
2. Create a Cloudflare API token with the account permissions **Workers Scripts: Edit** and **D1: Edit**.
   Save it in that environment as the secret `CLOUDFLARE_API_TOKEN`, and your account ID as
   `CLOUDFLARE_ACCOUNT_ID`.
3. Run `npm run save-config` to store the three files Git ignores. It needs the GitHub CLI. Run it
   again whenever `npm run prepare-worker` changes them.
4. Set the repository variable `AUTO_DEPLOY` to `true`. Any other value turns deploys off.

Two things stay manual. **Before** merging, add new tables or columns to the live database; the
deploy stops if any are missing. **After** merging, run `npm run register` if slash commands changed.

**Stats API**

The website reads stats from the bot with a secret key. Until you set one, the API refuses everyone. This
makes a key, saves it in `.env` and gives it to the bot:

```
KEY=$(openssl rand -hex 32)
printf '\nSTATS_KEY=%s\n' "$KEY" >> .env
printf %s "$KEY" | npx wrangler secret put STATS_KEY --config worker/wrangler.jsonc
```

Send it as `Authorization: Bearer <key>`.

Tell the bot where the website is, so `/unlink everything` can delete what someone wrote there. The website
needs the same key:

```
printf %s "https://YOUR-SITE" | npx wrangler secret put SITE_URL --config worker/wrangler.jsonc
```

| Request | Answer |
|---|---|
| `GET /api/players` | Every linked member: rank, wins, losses and LP this week |
| `GET /api/players/<Discord ID>` | The same for one member, with their last 20 games and up to a year of daily ranks |
| `GET /api/games/<match ID>` | One match, with the stats of each member who played in it |
| `GET /api/live` | Games being played right now, with everyone's champion. Names only members, except in Ranked 5s |
| `GET /api/duos` | Every pair of members who have shared a game: games and wins as teammates and as opponents |
| `GET /api/duos/<Discord ID>/<Discord ID>` | One pair, with their 5 best champion pairs and last 20 shared games. Opponent wins are the first member's |
| `GET /api/staff/<Discord ID>` | Whether someone is in the server, and can manage messages there, right now |

Members who use `/privacy` have `hidden: true` and no games, history or duos. Their rank still shows, as it does
on the leaderboard.

**Replace the Riot key**

Save the new key in `.env`, then run `npx wrangler secret put RIOT_API_KEY` from `worker/` and paste
it. Members do not need to link again.

**Replace a deleted channel**

Create a channel with the same name as in `server.config.js`, or run `npm run setup`. Then run
`npm run prepare-worker` and `npm run deploy`. With automatic deploys, also run `npm run save-config`.

## License and legal

The code is under the [MIT License](LICENSE).

This project isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or
anyone officially involved in producing or managing Riot Games properties. Riot Games, and all
associated properties are trademarks or registered trademarks of Riot Games, Inc.
