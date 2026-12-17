import { useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { child, increment, onValue, ref, runTransaction, update as dbUpdate } from 'firebase/database';
import { auth, db } from './firebase';
import seed from './seed.json';

/** `order` is the database sort position; new teams and tasks get theirs when saved. */
export interface Team {
  id: string; name: string; color: string; order?: number;
  members?: string[];
  /** Marked by the organisers (never guessed). Only used to filter the lottery; stored as plain lists because names can contain characters Firebase keys can't. */
  male?: string[]; female?: string[];
}
export interface Task { id: string; name: string; order?: number }
/** An anonymous note on the Letters wall. New letters need `approved` by the Control room before they show publicly; `flagged` hides an already-approved one again. */
export interface Letter { id: string; text: string; at: number; approved?: boolean; flagged?: boolean; order?: number }
export interface State {
  title: string;
  /** Local date and time of the event, "YYYY-MM-DDTHH:mm". */
  event: string;
  teams: Team[];
  tasks: Task[];
  /** scores[teamId][taskId] */
  scores: Record<string, Record<string, number>>;
  /** Lottery draw counts, keyed "teamId::memberName" — how many times each member has been picked. */
  lotteryPicks?: Record<string, number>;
  letters?: Letter[];
}

/** Connection to the database. `loaded` means `state` holds live data, not just this browser's last copy. */
export interface SyncStatus { online: boolean; loaded: boolean; error: string | null }

type Keyed<T> = Record<string, Omit<T, 'id'>>;
/** Shape stored at /party. Firebase drops empty objects, so any part can be missing. */
interface DbState { title?: string; event?: string; teams?: Keyed<Team>; tasks?: Keyed<Task>; scores?: State['scores']; lotteryPicks?: State['lotteryPicks']; letters?: Keyed<Letter> }

const CACHE_KEY = 'xmas-party-cache-v2';
/** Data from before the move to Firebase. Only read, never overwritten. */
const OLD_KEY = 'xmas-celebration-state-v1';
const party = ref(db, 'party');

function load(): State {
  try {
    const raw = localStorage.getItem(CACHE_KEY) ?? localStorage.getItem(OLD_KEY);
    if (raw) return { ...(seed as State), ...JSON.parse(raw) };
  } catch { /* storage unavailable: fall back to the built-in data */ }
  return structuredClone(seed as State);
}

let state: State = load();
let status: SyncStatus = { online: false, loaded: false, error: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const setStatus = (s: Partial<SyncStatus>) => { status = { ...status, ...s }; emit(); };

function toKeyed<T extends { id: string; order?: number }>(items: T[]): Keyed<T> {
  let last = -1;
  return Object.fromEntries(items.map(({ id, ...rest }) => {
    const order = rest.order ?? last + 1;
    last = Math.max(last, order);
    return [id, { ...rest, order }];
  })) as Keyed<T>;
}
function fromKeyed<T extends { id: string; order?: number }>(items: Keyed<T> = {}): T[] {
  return Object.entries(items)
    .map(([id, v]) => ({ ...v, id }) as unknown as T)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : 1));
}
/** Comma-separated text to a list of names. */
const parseMembers = (text: string): string[] => text.split(',').map((n) => n.trim()).filter(Boolean);
/** Members were first saved as one comma-separated string; Firebase can also return a list with gaps as an object. */
const readMembers = (v: unknown): string[] =>
  typeof v === 'string' ? parseMembers(v) : Object.values(v ?? {}).filter((n): n is string => !!n);

/** Lottery keys contain member names, and Firebase keys can't contain . # $ [ ] / (e.g. "Reshmi P.R"). */
const encodeKey = (k: string) => encodeURIComponent(k).replace(/\./g, '%2E');
const mapKeys = <T,>(o: Record<string, T> = {}, fn: (k: string) => string): Record<string, T> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [fn(k), v]));

const toDb = (s: State): DbState => ({
  title: s.title, event: s.event, teams: toKeyed(s.teams), tasks: toKeyed(s.tasks), scores: s.scores,
  lotteryPicks: mapKeys(s.lotteryPicks, encodeKey),
  letters: toKeyed(s.letters ?? []),
});
const fromDb = (d: DbState): State => ({
  title: d.title ?? seed.title,
  event: d.event ?? seed.event,
  teams: fromKeyed<Team>(d.teams).map((t) => ({ ...t, members: readMembers(t.members), male: readMembers(t.male), female: readMembers(t.female) })),
  tasks: fromKeyed<Task>(d.tasks),
  scores: d.scores ?? {},
  lotteryPicks: mapKeys(d.lotteryPicks, decodeURIComponent),
  letters: fromKeyed<Letter>(d.letters),
});

/** Collects the smallest set of path writes that turns `a` into `b` (null deletes). */
function diff(a: object, b: object, path = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;
  const isObj = (v: unknown): v is object => typeof v === 'object' && v !== null;
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const p = path ? `${path}/${k}` : k;
    if (!(k in B)) out[p] = null;
    else if (Array.isArray(B[k])) { if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) out[p] = B[k]; } // lists are saved whole
    else if (isObj(A[k]) && isObj(B[k])) diff(A[k], B[k], p, out);
    else if (A[k] !== B[k]) out[p] = B[k];
  }
  return out;
}

function write(changes: Record<string, unknown>, at = party): void {
  if (!status.loaded || !Object.keys(changes).length) return;
  // Firebase applies this locally straight away (through listen() below), and undoes it if the server refuses.
  dbUpdate(at, changes).then(
    () => { if (status.error) setStatus({ error: null }); },
    () => setStatus({ error: 'A change was not saved. This account may not be allowed to edit.' }),
  );
}

let empty = false;
/** First sign-in on an empty database: upload this browser's data. The transaction never replaces existing data. */
function seedIfEmpty(): void {
  if (!empty || !auth.currentUser) return;
  const initial = toDb(state);
  runTransaction(party, (cur) => cur ?? initial).catch(() =>
    setStatus({ error: 'Could not set up the database. This account may not be allowed to edit.' }));
}

let textMembers: Record<string, string[]> = {};
/** Once someone is signed in, replace members still saved as text with lists. */
function convertTextMembers(): void {
  if (!auth.currentUser) return;
  const changes = textMembers;
  textMembers = {};
  write(changes);
}

function listen(): void {
  onValue(party, (snap) => {
    const val = snap.val() as DbState | null;
    empty = !val;
    if (!val) { setStatus({ loaded: false, error: null }); seedIfEmpty(); return; }
    state = fromDb(val);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(state)); } catch { /* only used for the next start */ }
    if (status.loaded) emit(); else {
      for (const [id, t] of Object.entries(val.teams ?? {})) {
        if (typeof t.members === 'string') textMembers[`teams/${id}/members`] = readMembers(t.members);
      }
      setStatus({ loaded: true, error: null });
      convertTextMembers();
    }
  }, () => {
    // Firebase stops listening after a refusal, so keep trying.
    setStatus({ error: 'The database refused access. Check its rules in the Firebase console.' });
    setTimeout(listen, 5000);
  });
}
listen();
onValue(ref(db, '.info/connected'), (snap) => setStatus({ online: snap.val() === true }));
onAuthStateChanged(auth, () => { seedIfEmpty(); convertTextMembers(); });

export function getState(): State { return state; }

/** Apply a change and save only the parts that differ. Every open screen, on any device, gets it. */
export function update(fn: (draft: State) => void): void {
  const draft = structuredClone(state);
  fn(draft);
  write(diff(toDb(state), toDb(draft)));
}

/** Add to a score on the server, so people scoring at the same time don't overwrite each other. */
export function addPoints(teamId: string, taskId: string, points: number): void {
  // Written at the team's row: increments under a nested key ("scores/a/b") don't stack locally while unsent.
  write({ [taskId]: increment(points) }, child(party, `scores/${teamId}`));
}

/** Post a letter to the wall. No sign-in needed: anyone can post, same as the database rules allow. */
export function addLetter(text: string): void {
  const trimmed = text.trim().slice(0, 500);
  if (!trimmed) return;
  update((d) => { d.letters = d.letters || []; d.letters.push({ id: uid('l'), text: trimmed, at: Date.now() }); });
}

/** Flag or unflag a letter. Anyone can flag (hides it from the public wall); only the Control room can unflag. */
export function setLetterFlag(id: string, flagged: boolean): void {
  update((d) => { const l = (d.letters || []).find((x) => x.id === id); if (l) l.flagged = flagged; });
}

/** Approve (or un-approve) a letter. Only the Control room does this; new letters are not public until approved. */
export function setLetterApproved(id: string, approved: boolean): void {
  update((d) => { const l = (d.letters || []).find((x) => x.id === id); if (l) l.approved = approved; });
}

export function resetToSeed(): void { update((d) => Object.assign(d, structuredClone(seed as State))); }

export const useStore = (): State => useSyncExternalStore(subscribe, getState);
export const useSyncStatus = (): SyncStatus => useSyncExternalStore(subscribe, () => status);

export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
