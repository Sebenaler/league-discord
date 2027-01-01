import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { auth } from "./auth";
import { askBot } from "./bot";
import type { DiscordMember } from "./discord";

// cache() shares one read between every component on the page.
export const getMember = cache(async (): Promise<DiscordMember | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { discordId: id, name } = session.user;
  // The cookie lasts a week, so check that they have not left, been kicked or been banned since.
  const gone = await hasLeft(id).catch((e) => {
    console.error("Could not check who is in the server", e);
    return false; // an outage should not sign everyone out
  });
  return gone ? null : { id, name };
});

// Saved for up to five minutes for each person, so that pages do not ask Discord every time.
async function hasLeft(id: string): Promise<boolean> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  return (await askBot<{ member?: boolean }>(`/api/staff/${id}`)).member === false;
}

// Call this in every function that returns private data, so no page can forget it.
export async function requireMember(): Promise<DiscordMember> {
  return (await getMember()) ?? redirect("/sign-in");
}
