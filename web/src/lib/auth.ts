import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getServerMember } from "./discord";

const WEEK = 7 * 24 * 60 * 60; // seconds

// BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment by the library.
// It is given no database: the session is an encrypted cookie that only this server can read.
export const auth = betterAuth({
  session: {
    expiresIn: WEEK,
    // Not extended by visiting, so everyone's membership is checked again at least once a week.
    cookieCache: { enabled: true, strategy: "jwe", maxAge: WEEK, refreshCache: false },
  },
  account: { storeAccountCookie: false }, // Discord's token is not needed after signing in
  user: { additionalFields: { discordId: { type: "string", required: true } } },
  disabledPaths: ["/update-user"], // it would let a member change their discordId to someone else's
  socialProviders: {
    discord: {
      clientId: process.env.DISCORD_CLIENT_ID ?? "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
      disableDefaultScope: true, // it would ask for their email
      scope: ["identify", "guilds.members.read"],
      overrideUserInfoOnSignIn: true, // pick up a new nickname
      // Returning null refuses the sign-in.
      async getUserInfo({ accessToken }) {
        const serverId = process.env.DISCORD_GUILD_ID;
        if (!accessToken || !serverId) return null;
        const member = await getServerMember(accessToken, serverId).catch((e) => {
          console.error("Could not reach Discord", e);
          return null;
        });
        if (!member) return null;
        return {
          // The library needs an email. This one cannot exist, because .invalid is reserved.
          user: { name: member.name, email: `${member.id}@discord.invalid`, emailVerified: false, discordId: member.id },
          data: member as never,
        };
      },
    },
  },
  onAPIError: { errorURL: "/sign-in" },
  plugins: [nextCookies()], // lets server actions set cookies; must be last
});
