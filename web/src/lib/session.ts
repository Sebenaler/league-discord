import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import type { DiscordMember } from "./discord";

// cache() shares one read between every component on the page.
export const getMember = cache(async (): Promise<DiscordMember | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session && { id: session.user.discordId, name: session.user.name };
});

// Call this in every function that returns private data, so no page can forget it.
export async function requireMember(): Promise<DiscordMember> {
  return (await getMember()) ?? redirect("/sign-in");
}
