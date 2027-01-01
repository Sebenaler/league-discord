import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { isFromBot } from "@/lib/from-bot";

// The bot calls this for "/unlink everything". It deletes all that someone made on the website, because
// the database deletes what belongs to a member along with them. Safe to repeat.
export async function DELETE(request: Request, { params }: RouteContext<"/api/members/[id]">) {
  if (!isFromBot(request)) return new Response(null, { status: 401 });
  const { id } = await params;
  try {
    await getDb().delete(members).where(eq(members.id, id));
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("Could not delete a member", e);
    return new Response(null, { status: 500 });
  }
}
