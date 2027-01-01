"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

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
