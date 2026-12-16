import type { Team } from './store';

/** Marked by the organisers, never guessed. Used only to filter the lottery. */
export type Gender = 'male' | 'female';

export const genderOf = (t: Pick<Team, 'male' | 'female'>, name: string): Gender | undefined =>
  t.male?.includes(name) ? 'male' : t.female?.includes(name) ? 'female' : undefined;

/** For matching pasted names to members: ignore case and extra spaces. */
export const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Puts one member in exactly one of the two lists, or in neither (`undefined`). Edits the team in place. */
export function setGender(t: Team, name: string, g: Gender | undefined): void {
  t.male = (t.male || []).filter((m) => m !== name);
  t.female = (t.female || []).filter((m) => m !== name);
  if (g === 'male') t.male.push(name);
  if (g === 'female') t.female.push(name);
}

/** not marked -> male -> female -> not marked */
export const nextGender = (g: Gender | undefined): Gender | undefined => (g === undefined ? 'male' : g === 'male' ? 'female' : undefined);

/** Splits pasted text on commas and new lines. */
export const parseNames = (text: string): string[] => text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);

/**
 * Marks everyone in `males` / `females` across all teams (matched ignoring case and spaces). Only listed people change.
 * Someone listed as both is skipped. Edits the teams in place and reports what happened.
 */
export function bulkMark(teams: Team[], males: string[], females: string[]) {
  const mset = new Set(males.map(norm)), fset = new Set(females.map(norm));
  const both = [...mset].filter((n) => fset.has(n));
  const known = new Set(teams.flatMap((t) => (t.members || []).map(norm)));
  const unmatched = [...new Set([...males, ...females].filter((n) => !known.has(norm(n))))];
  let male = 0, female = 0;
  for (const t of teams) {
    for (const name of t.members || []) {
      const n = norm(name);
      if (both.includes(n)) continue;
      if (mset.has(n)) { setGender(t, name, 'male'); male++; }
      else if (fset.has(n)) { setGender(t, name, 'female'); female++; }
    }
  }
  return { male, female, both, unmatched };
}
