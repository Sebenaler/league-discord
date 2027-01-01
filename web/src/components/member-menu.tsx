import { signOut } from "@/lib/actions";
import { getMember } from "@/lib/session";

export async function MemberMenu() {
  const member = await getMember();
  if (!member) return null;
  return (
    <form action={signOut} className="flex items-center gap-4 text-sm">
      <span>{member.name}</span>
      <button type="submit" className="cursor-pointer text-muted hover:text-foreground">Sign out</button>
    </form>
  );
}
