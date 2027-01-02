import Link from "next/link";
import { linkClass, PageTitle } from "@/components/page-title";

export default function DuoNotFound() {
  return (
    <>
      <PageTitle note={<>It takes two different members who have both linked a League account with <code>/link</code> in Discord.</>}>No such duo</PageTitle>
      <Link href="/duos" className={linkClass}>See all duos</Link>
    </>
  );
}
