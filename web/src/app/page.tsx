import { Leaderboard } from "@/components/leaderboard";
import { getPlayers } from "@/lib/players";

export default async function HomePage() {
  const players = await getPlayers();
  return (
    <>
      <h1 className="text-3xl font-bold">Leaderboard</h1>
      <p className="mt-2 mb-6 text-muted">Ranked Solo/Duo. These are sample players until the bot is connected.</p>
      <Leaderboard players={players} />
    </>
  );
}
