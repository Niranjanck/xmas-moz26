import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../audio';
import { burst } from './Effects';

export interface StageWinner { key: string; name: string; alreadySelected: boolean }
export interface StageGroup { teamId: string; teamName: string; color: string; pool: string[]; winners: StageWinner[] }

const STRIP = 26;
const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const pickOne = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** The names that flash past before the reel stops. The winner is always the last one: the draw is already decided. */
function buildStrip(pool: string[], winner: string): string[] {
  const names = pool.length ? pool : [winner];
  const out: string[] = [];
  let last = '';
  for (let i = 0; i < STRIP - 1; i++) {
    let n = pickOne(names);
    for (let g = 0; names.length > 1 && (n === last || (i === STRIP - 2 && n === winner)) && g < 12; g++) n = pickOne(names);
    out.push(n); last = n;
  }
  out.push(winner);
  return out;
}

interface Slot { gi: number; wi: number; team: string; color: string; strip: string[]; winner: StageWinner }
type Status = { s: 'idle' | 'spin' | 'done'; dur: number };

function Reel({ slot, h, status, onLand }: { slot: Slot; h: number; status: Status; onLand: (el: HTMLElement) => void }) {
  const win = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const landRef = useRef(onLand);
  landRef.current = onLand;
  const end = -(slot.strip.length - 1) * h;

  useEffect(() => {
    const el = strip.current!;
    if (status.s === 'idle') { el.style.transition = 'none'; el.style.transform = 'translateY(0)'; return; }
    if (status.s === 'done') { el.style.transition = 'none'; el.style.transform = `translateY(${end}px)`; return; }
    // spinning: rewind, then ease out to the winner. Ticks follow the same easing so the sound slows down with the reel.
    const timers: number[] = [];
    const dur = status.dur;
    win.current?.scrollIntoView({ block: 'center', behavior: dur ? 'smooth' : 'auto' });
    el.style.transition = 'none'; el.style.transform = 'translateY(0)'; void el.offsetHeight;
    if (dur > 0) {
      el.style.transition = `transform ${dur}ms cubic-bezier(.165,.84,.44,1)`;
      el.style.transform = `translateY(${end}px)`;
      const n = slot.strip.length - 1;
      for (let i = 1; i <= n; i++) {
        const t = dur * (1 - Math.pow(1 - i / n, 1 / 4)); // easeOutQuart, inverted
        timers.push(window.setTimeout(() => audio.playSfx('tick', { volume: 0.35, minIntervalMs: 45, vary: true }), t));
      }
    } else {
      el.style.transform = `translateY(${end}px)`;
    }
    timers.push(window.setTimeout(() => win.current && landRef.current(win.current), dur));
    return () => timers.forEach(clearTimeout);
  }, [status.s, status.dur, end, slot.strip.length]);

  const label = `${slot.team}, draw ${slot.wi + 1}: ${status.s === 'done' ? slot.winner.name : 'not drawn yet'}`;
  return (
    <div ref={win} className={`lt-win ${status.s}`} style={{ '--tc': slot.color } as CSSProperties} role="group" aria-label={label}>
      <div className="lt-q" aria-hidden="true">?</div>
      <div className="lt-strip" ref={strip} aria-hidden="true">
        {slot.strip.map((n, i) => <div className="lt-item" key={i}><span>{n}</span></div>)}
      </div>
      {status.s === 'done' && slot.winner.alreadySelected && <span className="lt-badge">already picked</span>}
    </div>
  );
}

/**
 * Full-screen draw show. The winners are decided before it opens; this only presents them, one reel per pick.
 * `onFinish` fires once, when every reel has landed: that is the moment the draw counts and is saved.
 * Closing early cancels the draw and nothing is saved.
 */
export default function LotteryStage({ groups, onFinish, onClose, onAgain }: {
  groups: StageGroup[]; onFinish: () => void; onClose: () => void; onAgain: () => void;
}) {
  const slots = useMemo<Slot[]>(() => groups.flatMap((g, gi) =>
    g.winners.map((w, wi) => ({ gi, wi, team: g.teamName, color: g.color, strip: buildStrip(g.pool, w.name), winner: w }))), [groups]);
  // reading order across the screen: every team's first pick, then every team's second, and so on (used to space out the landings)
  const order = useMemo(() => slots.map((_, i) => i).sort((a, b) => slots[a].wi - slots[b].wi || slots[a].gi - slots[b].gi), [slots]);
  const [status, setStatus] = useState<Status[]>(() => slots.map(() => ({ s: 'idle', dur: 0 })));
  const [said, setSaid] = useState('');
  const fired = useRef(false);
  const mainBtn = useRef<HTMLButtonElement>(null);

  const mostPerTeam = Math.max(1, ...groups.map((g) => g.winners.length));
  const h = mostPerTeam <= 1 ? 150 : mostPerTeam <= 2 ? 118 : mostPerTeam <= 4 ? 92 : mostPerTeam <= 7 ? 70 : 54;
  const done = status.filter((x) => x.s === 'done').length;
  const allDone = done === slots.length;
  const started = status.some((x) => x.s !== 'idle');
  const still = prefersReducedMotion();

  const begin = (idxs: number[], dur: (k: number) => number) =>
    setStatus((prev) => prev.map((x, i) => { const k = idxs.indexOf(i); return k < 0 ? x : { s: 'spin', dur: still ? 0 : dur(k) }; }));

  // one press starts every reel of every team together; they land a beat apart so each winner gets its moment
  const spinAll = () => begin(order, (k) => 2800 + Math.min(k, 14) * 150);
  const revealNow = () => setStatus((prev) => prev.map((x) => ({ ...x, s: 'done' })));

  const land = (i: number) => (el: HTMLElement) => {
    setStatus((prev) => prev[i].s === 'done' ? prev : prev.map((x, k) => (k === i ? { ...x, s: 'done' } : x)));
    audio.playSfx('new-leader', { volume: 0.7, minIntervalMs: 250 });
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2);
    setSaid(`${slots[i].team}: ${slots[i].winner.name}`);
  };

  useEffect(() => {
    if (allDone && !fired.current) {
      fired.current = true;
      audio.playSfx('final-bell', { volume: 0.6, minIntervalMs: 0 });
      onFinish();
    }
  }, [allDone, onFinish]);

  useEffect(() => { mainBtn.current?.focus(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onClose]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="lt-stage" role="dialog" aria-modal="true" aria-labelledby="lt-title" style={{ '--h': `${h}px` } as CSSProperties}>
      <div className="lt-top">
        <h2 id="lt-title">🎟 Lucky draw</h2>
        <span className="lt-progress" aria-hidden="true">{done} / {slots.length}</span>
        <button type="button" className="icon-btn" aria-label={allDone ? 'Close' : 'Cancel the draw'} onClick={onClose}>×</button>
      </div>

      <div className="lt-cols" style={{ '--cols': groups.length } as CSSProperties}>
        {groups.map((g, gi) => (
          <section className="lt-col" key={g.teamId} style={{ '--tc': g.color } as CSSProperties}>
            <header><span className="dot" style={{ color: g.color, background: g.color }} /><b>{g.teamName}</b></header>
            <div className="lt-reels">
              {slots.map((s, i) => s.gi === gi && <Reel key={i} slot={s} h={h} status={status[i]} onLand={land(i)} />)}
            </div>
          </section>
        ))}
      </div>

      <div className="lt-actions">
        {!allDone && (
          <button ref={mainBtn} type="button" className="btn pri" disabled={started} onClick={spinAll}>{started ? 'Spinning…' : 'Spin'}</button>
        )}
        {!allDone && started && <button type="button" className="btn ghost" onClick={revealNow}>Reveal all now</button>}
        {allDone && (
          <>
            <button ref={mainBtn} type="button" className="btn pri" onClick={onClose}>Done</button>
            <button type="button" className="btn" onClick={onAgain}>Draw again</button>
          </>
        )}
      </div>
      <div className="sr" aria-live="polite">{said}</div>
    </div>,
    document.body,
  );
}
