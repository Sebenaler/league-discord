import Link from "next/link";

export default function PlayerNotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">No such player</h1>
      <p className="mt-2 mb-6 text-muted">They may not have linked a League account. Members can do that by typing <code>/link</code> in Discord.</p>
      <Link href="/" className="text-gold hover:underline">Back to the leaderboard</Link>
    </>
  );
}
