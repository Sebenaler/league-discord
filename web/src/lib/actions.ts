"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { addComment, deleteComment } from "./comments";
import { setReaction } from "./reactions";

export async function signIn() {
  const { url } = await auth.api.signInSocial({
    body: { provider: "discord", callbackURL: "/", errorCallbackURL: "/sign-in" },
    headers: await headers(),
  });
  redirect(url ?? "/sign-in");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
}

// Each returns what went wrong, or null. refresh() sends the new list back in the same answer.
export async function addCommentAction(gameId: string, body: string) {
  const problem = await addComment(gameId, body);
  if (!problem) refresh();
  return problem;
}

export async function deleteCommentAction(id: number) {
  const problem = await deleteComment(id);
  if (!problem) refresh();
  return problem;
}

export async function setReactionAction(gameId: string, emoji: string, on: boolean) {
  const problem = await setReaction(gameId, emoji, on);
  if (!problem) refresh();
  return problem;
}
