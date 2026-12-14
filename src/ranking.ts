import type { State, Team } from './store';

export type Kind = 'f1' | 'bike' | 'cycle' | 'run' | 'snail' | 'koala' | 'koalaB';
export interface Ranked extends Team { tot: number }

export const KIND_LABEL: Record<Kind, string> = {
  f1: 'F1 car',
  bike: 'Motorbike',
  cycle: 'Bicycle',
  run: 'Running',
  snail: 'Snail',
  koala: 'Sleeping koala (0 points)',
  koalaB: 'Sleeping koala under a blanket (0 points)',
};

/** Seconds each vehicle takes to reach its spot on the track. */
export const DURATION: Record<Kind, number> = { f1: 2.2, bike: 2.8, cycle: 3.4, run: 4, snail: 9, koala: 0, koalaB: 0 };

export const total = (s: State, t: Team) => s.tasks.reduce((a, k) => a + (+(s.scores[t.id]?.[k.id] ?? 0) || 0), 0);

export const ranked = (s: State): Ranked[] => s.teams.map((t) => ({ ...t, tot: total(s, t) })).sort((a, b) => b.tot - a.tot);

/** Shared ranks: teams on the same score get the same number (50, 50, 30 → 1, 1, 2). */
export function ranks(r: Ranked[]): number[] {
  const levels = [...new Set(r.map((t) => t.tot))].sort((a, b) => b - a);
  return r.map((t) => levels.indexOf(t.tot) + 1);
}

/**
 * Vehicle rules:
 * - everyone on 0 points: everyone drives an F1 car;
 * - by score level among teams with points: F1 car, motorbike, bicycle, then runners,
 *   and the snail for the lowest level once there are 4 or more levels (ties share a vehicle);
 * - 0 points while others have points: sleeping koala, under a blanket when it is the only team on 0.
 */
export function kinds(r: Ranked[]): Kind[] {
  const scored = r.filter((t) => t.tot > 0);
  const zeros = r.length - scored.length;
  if (!scored.length) return r.map(() => 'f1');
  const levels = [...new Set(scored.map((t) => t.tot))].sort((a, b) => b - a);
  const nl = levels.length;
  return r.map((t): Kind => {
    if (t.tot <= 0) return zeros === 1 ? 'koalaB' : 'koala';
    const d = levels.indexOf(t.tot);
    if (d === 0) return 'f1';
    if (d === 1) return 'bike';
    if (d === 2) return 'cycle';
    return nl >= 4 && d === nl - 1 ? 'snail' : 'run';
  });
}

export function parseLocal(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date(2026, 11, 17, 10, 0);
}
