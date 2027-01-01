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
| `src/db/` | The database: its tables and the connection |
| `drizzle/` | Every change made to the tables, in order, as SQL |

## Where the stats come from

The site's server asks the bot's stats API and shares the answer between everyone for a minute. It is never
more than five minutes old. The bot itself checks ranks every few minutes, so a new rank can take a little
longer to appear. If the bot cannot be reached and there is no recent answer, the page says so.

The rank chart leaves a gap for days the bot did not save, such as while someone hides their results. It
needs at least two days to draw.

## Database

What members write is kept in Postgres, hosted by [Neon](https://neon.com). Stats are not: they stay in the
bot's own database.

To change a table:

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate -- --name what_changed`. It writes the SQL to `drizzle/`.
3. Read the SQL, then commit it. Never edit a file that has already been merged; add another.

Merging to `main` runs any new files on the live database, then builds the site. If one fails, the build
stops and the old site stays up. The old site keeps running until the new one is ready, so a change must
work with both: add a column in one pull request, and remove one only after nothing uses it.

Tests run the same files on a throwaway Postgres, so they need no setup.

### Connect it to Vercel

In the Vercel project, open **Storage**, create a **Neon** database and connect it to **Production** only.
This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.

## Comments and reactions

Anyone signed in can react to a game or comment on it, and can remove only their own. Names come from Discord
and are updated whenever that person does either. `src/lib/reaction-list.ts` has the emoji on offer. If the database cannot be reached, the rest of the page still works.

`/unlink` in Discord leaves comments alone, unless someone chooses `everything: True`. The bot then asks the
site to delete all they wrote, using the same key the site uses to read stats.

## Signing in

Discord confirms who someone is and whether they are in the server. Anyone else is refused. The site asks
for their identity and their profile in the server, not their email.

Sessions are not in the database. Each one is an encrypted cookie that lasts a week, and the site asks
the bot whether that person is still in the server, so anyone who leaves or is banned loses access within about
five minutes. If the bot or Discord cannot answer, the cookie is trusted until they can. To sign everyone out at once, change `BETTER_AUTH_SECRET`.

Staff can delete anyone's comment. They are the same people as in the bot: anyone who can manage messages in
the server. The site asks the bot each time, so it does not wait for them to sign in again.

Functions that return private data call `requireMember()` themselves, so a new page cannot forget to.
