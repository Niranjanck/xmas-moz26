/** Public leaderboard from the Secret Santa sleigh-ride game. */
const GAME_PATH = '/sso-game';

export type TotalLeader = { name: string; score: number };
export type SleighWinners = {
  /** Current #1 on the public board, shown first — may be a malpracticed entry. */
  fake: TotalLeader | null;
  /** First entry not on the malpractice list, or null if the top entry is already legitimate. */
  real: TotalLeader | null;
};

type BoardEntry = { name?: string; score?: number };
type GameScores = { leaderboard?: { total?: BoardEntry[] } };

const normalize = (s: string) => s.trim().toLowerCase();

function toLeader(e: BoardEntry | undefined): TotalLeader | null {
  if (!e || typeof e.name !== 'string' || !e.name.trim()) return null;
  const score = Number(e.score);
  if (!Number.isFinite(score)) return null;
  return { name: e.name.trim(), score };
}

/** Comma-separated names to treat as malpracticed, set via VITE_MALPRACTICED_NAMES. */
function malpracticedNames(): Set<string> {
  const raw = (import.meta.env.VITE_MALPRACTICED_NAMES as string | undefined) || '';
  return new Set(raw.split(',').map(normalize).filter(Boolean));
}

export async function fetchSleighWinners(): Promise<SleighWinners> {
  const res = await fetch(GAME_PATH, {
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (!res.ok) return { fake: null, real: null };
  const data = (await res.json()) as GameScores;
  const board = data?.leaderboard?.total ?? [];
  const fake = toLeader(board[0]);
  if (!fake) return { fake: null, real: null };

  const cheats = malpracticedNames();
  if (!cheats.size) return { fake, real: fake };

  let real: TotalLeader | null = null;
  for (const entry of board) {
    const leader = toLeader(entry);
    if (leader && !cheats.has(normalize(leader.name))) { real = leader; break; }
  }
  return { fake, real };
}
