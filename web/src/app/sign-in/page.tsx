import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { buttonClass, PageTitle } from "@/components/page-title";
import { signIn } from "@/lib/actions";
import { getMember } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="mx-auto max-w-lg rounded-3xl glass p-8 sm:mt-10 sm:p-12">
      <PageTitle note="Ranks, live games and duos for members of our Discord server.">Sign in</PageTitle>
      <Suspense>
        <Notice searchParams={searchParams} />
      </Suspense>
      <form action={signIn}>
        <button type="submit" className={buttonClass}>
          Continue with Discord
        </button>
      </form>
    </div>
  );
}

async function Notice({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  if (await getMember()) redirect("/");
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="mb-6 rounded-xl bg-loss/10 px-4 py-3">
      {error === "access_denied" ? "You cancelled signing in."
        : error === "unable_to_get_user_info" ? "We could not confirm that you are in the Discord server. Join it, then try again."
        : "Signing in did not work. Please try again."}
    </p>
  );
}
