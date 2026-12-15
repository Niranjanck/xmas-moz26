/** Public total-score leader from the Secret Santa sleigh-ride game. */
const GAME_PATH = '/sso-game';

export type TotalLeader = { name: string; score: number };

type BoardEntry = { name?: string; score?: number };
type GameScores = { leaderboard?: { total?: BoardEntry[] } };

export async function fetchTotalLeader(): Promise<TotalLeader | null> {
  const res = await fetch(GAME_PATH, {
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as GameScores;
  const top = data?.leaderboard?.total?.[0];
  if (!top || typeof top.name !== 'string' || !top.name.trim()) return null;
  const score = Number(top.score);
  if (!Number.isFinite(score)) return null;
  return { name: top.name.trim(), score };
}
