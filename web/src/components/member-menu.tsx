import { signOut } from "@/lib/actions";
import { getMember } from "@/lib/session";
import { MyPage } from "./nav";

export async function MyPageLink() {
  const member = await getMember();
  return member && <MyPage id={member.id} />;
}

export async function SignOut() {
  const member = await getMember();
  if (!member) return null;
  return (
    <form action={signOut}>
      <button type="submit" title={`Signed in as ${member.name}`} className="min-h-11 cursor-pointer text-sm whitespace-nowrap text-muted hover:text-foreground">Sign out</button>
    </form>
  );
}
