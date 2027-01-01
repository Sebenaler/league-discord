"use client"; // error pages must be client components

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="mt-2 mb-6 text-muted">The stats could not be loaded. The bot may be restarting, so try again in a minute.</p>
      <button type="button" onClick={() => retry()} className="cursor-pointer rounded-lg bg-gold px-5 py-3 font-semibold text-background hover:brightness-110">
        Try again
      </button>
    </div>
  );
}
