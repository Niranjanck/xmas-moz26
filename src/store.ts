import { useSyncExternalStore } from 'react';
import seed from './seed.json';

export interface Team { id: string; name: string; color: string; members?: string[] }
export interface Task { id: string; name: string }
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
}

const KEY = 'xmas-celebration-state-v1';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null;
const listeners = new Set<() => void>();

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...(seed as State), ...JSON.parse(raw) };
  } catch { /* storage unavailable: fall back to the built-in data */ }
  return structuredClone(seed as State);
}

let state: State = load();
const emit = () => listeners.forEach((l) => l());

function receive(next: State) { state = next; emit(); }
// Another tab or window on this computer changed the data (the Control room, usually).
channel?.addEventListener('message', (e: MessageEvent<State>) => receive(e.data));
addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  try { receive(JSON.parse(e.newValue)); } catch { /* ignore malformed data */ }
});

export function getState(): State { return state; }

/** Apply a change, save it and tell every other open screen. */
export function update(fn: (draft: State) => void): void {
  const draft = structuredClone(state);
  fn(draft);
  state = draft;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* still works for this tab */ }
  channel?.postMessage(state);
  emit();
}

export function resetToSeed(): void { update((d) => Object.assign(d, structuredClone(seed as State))); }

export function useStore(): State {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getState);
}

export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
