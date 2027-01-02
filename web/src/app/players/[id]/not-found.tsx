import Link from "next/link";
import { linkClass, PageTitle } from "@/components/page-title";

export default function PlayerNotFound() {
  return (
    <>
      <PageTitle note={<>They may not have linked a League account. Members can do that by typing <code>/link</code> in Discord.</>}>No such player</PageTitle>
      <Link href="/" className={linkClass}>Back to the ladder</Link>
    </>
  );
}
