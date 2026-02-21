import { supabase } from "@/lib/supabase";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const params = await searchParams;

  const key = (params?.key ?? "").toString();
  const adminKey = (process.env.ADMIN_KEY ?? "").toString();

  if (key !== adminKey) {
    return (
      <main style={{ padding: 20 }}>
        <h1>Acesso negado</h1>
      </main>
    );
  }

  const { data: players } = await supabase
    .from("players")
    .select("id,name");

  const { data: ratings } = await supabase
    .from("ratings")
    .select("player_id, score");

  const map: any = {};

  players?.forEach((p) => {
    map[p.id] = { name: p.name, scores: [] };
  });

  ratings?.forEach((r) => {
    if (map[r.player_id]) {
      map[r.player_id].scores.push(Number(r.score));
    }
  });

  const ranking = Object.values(map)
    .map((p: any) => ({
      name: p.name,
      avg: p.scores.length
        ? p.scores.reduce((a: number, b: number) => a + b, 0) /
          p.scores.length
        : 0,
      votes: p.scores.length,
    }))
    .sort((a: any, b: any) => b.avg - a.avg);

  return (
    <main style={{ padding: 20 }}>
      <h1>Ranking</h1>

      {ranking.map((p: any, i: number) => (
        <div key={i}>
          {i + 1}. {p.name} — {p.avg.toFixed(2)} ({p.votes} votos)
        </div>
      ))}
    </main>
  );
}