import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signIn } from "@/lib/actions";
import { getMember } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <>
      <h1 className="text-3xl font-bold">Sign in</h1>
      <p className="mt-2 mb-6 text-muted">League Companion is for members of our Discord server.</p>
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <form action={signIn}>
        <button type="submit" className="cursor-pointer rounded-lg bg-gold px-5 py-3 font-semibold text-background hover:brightness-110">
          Continue with Discord
        </button>
      </form>
    </>
  );
}

async function Notice({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  if (await getMember()) redirect("/");
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-6 rounded-lg border border-loss px-4 py-3">
      {error === "access_denied" ? "You cancelled signing in."
        : error === "unable_to_get_user_info" ? "We could not confirm that you are in the Discord server. Join it, then try again."
        : "Signing in did not work. Please try again."}
    </p>
  );
}
