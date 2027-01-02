"use client"; // error pages must be client components

import { buttonClass, PageTitle } from "@/components/page-title";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <PageTitle note="The stats could not be loaded. The bot may be restarting, so try again in a minute.">Something went wrong</PageTitle>
      <button type="button" onClick={() => retry()} className={buttonClass}>
        Try again
      </button>
    </div>
  );
}
