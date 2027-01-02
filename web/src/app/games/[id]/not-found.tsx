import Link from "next/link";
import { linkClass, PageTitle } from "@/components/page-title";

export default function GameNotFound() {
  return (
    <>
      <PageTitle note={<>It may not have been saved, or the members who played in it hide their results.</>}>No such game</PageTitle>
      <Link href="/" className={linkClass}>Back to the ladder</Link>
    </>
  );
}
