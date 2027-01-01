# League Companion

The website for the League Discord server, built with Next.js. Only members of the server can sign in. Its
stats come from the bot.

## Set up

1. In the [Discord Developer Portal](https://discord.com/developers/applications), open the bot's
   application and go to **OAuth2**.
2. Under **Redirects**, add `http://localhost:3000/api/auth/callback/discord` and save.
3. Copy the **Client ID**, then press **Reset Secret** and copy the **Client Secret**. This is not the bot
   token, so the bot keeps working.
4. Run `cp .env.example .env.local` and fill it in. The bot needs a stats key first: see "Stats API" in the
   [main README](../README.md).

```sh
npm ci
npm run dev    # http://localhost:3000
npm test
npm run lint
npm run build  # also checks types
```

| Path | Purpose |
|---|---|
| `src/app/` | Pages and the layout around them |
| `src/components/` | Pieces of the interface |
| `src/lib/` | Data and rules, with no React |

## Where the stats come from

The site's server asks the bot's stats API and shares the answer between everyone for a minute. It is never
more than five minutes old. The bot itself checks ranks every few minutes, so a new rank can take a little
longer to appear. If the bot cannot be reached and there is no recent answer, the page says so.

The rank chart leaves a gap for days the bot did not save, such as while someone hides their results. It
needs at least two days to draw.

## Signing in

Discord confirms who someone is and whether they are in the server. Anyone else is refused. The site asks
for their identity and their profile in the server, not their email.

There is no database. The session is an encrypted cookie that lasts a week, so someone who leaves the
server loses access within a week. To sign everyone out at once, change `BETTER_AUTH_SECRET`.

Functions that return private data call `requireMember()` themselves, so a new page cannot forget to.
