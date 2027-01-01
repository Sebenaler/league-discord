import Link from "next/link";

export default function GameNotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">No such game</h1>
      <p className="mt-2 mb-6 text-muted">It may not have been saved, or the members who played in it hide their results.</p>
      <Link href="/" className="text-gold hover:underline">Back to the leaderboard</Link>
    </>
  );
}
