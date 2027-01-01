import Link from "next/link";

export default function DuoNotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">No such duo</h1>
      <p className="mt-2 mb-6 text-muted">It takes two different members who have both linked a League account with <code>/link</code> in Discord.</p>
      <Link href="/duos" className="text-gold hover:underline">See all duos</Link>
    </>
  );
}
