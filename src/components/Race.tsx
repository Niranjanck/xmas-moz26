import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { State } from '../store';
import { DURATION, KIND_LABEL, kinds, ranked, ranks } from '../ranking';
import { createLanes, type LaneEngine } from '../three/laneEngine';
import { IC, TI, veh } from '../icons';
import PillLink from './PillLink';
import { audio } from '../audio';

/** Static SVG artwork from icons.ts (constant strings, no user data). */
const Svg = ({ html, className }: { html: string; className?: string }) => (
  <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
);

export default function Race({ state }: { state: State }) {
  const root = useRef<HTMLElement>(null);
  const circuit = useRef<HTMLDivElement>(null);
  const engine = useRef<LaneEngine | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);

  const r = useMemo(() => ranked(state), [state]);
  const K = useMemo(() => kinds(r), [r]);
  const RK = useMemo(() => ranks(r), [r]);
  const rankCounts = RK.reduce<Record<number, number>>((m, n) => { m[n] = (m[n] || 0) + 1; return m; }, {});
  const max = Math.max(1, ...r.map((t) => t.tot));
  const anyScore = r.some((t) => t.tot > 0);
  const leaderTot = r[0]?.tot ?? 0;

  // When a team's score or vehicle changes, its vehicle drives (wheels turning) to the new spot.
  const startedAt = useRef(new Map<string, { sig: string; at: number }>());
  const now = performance.now();
  r.forEach((t, i) => {
    const sig = `${t.tot}|${K[i]}`, prev = startedAt.current.get(t.id);
    if (!prev || prev.sig !== sig) startedAt.current.set(t.id, { sig, at: now });
  });

  // Rank reordering: slide a lane from its old row to its new one (FLIP), and briefly
  // highlight a team that just moved up past another. Skipped under prefers-reduced-motion.
  const laneRefs = useRef(new Map<string, HTMLDivElement>());
  const lastTop = useRef(new Map<string, number>());
  const lastIndex = useRef(new Map<string, number>());
  const lastTotal = useRef(new Map<string, number>());
  const lastLeaderId = useRef<string | undefined>(undefined);
  const [overtaken, setOvertaken] = useState<Set<string>>(new Set());
  useLayoutEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const overtook: string[] = [];
    let pointsChanged = false;
    r.forEach((t, i) => {
      const prevIdx = lastIndex.current.get(t.id);
      if (prevIdx != null && i < prevIdx) overtook.push(t.id);
      lastIndex.current.set(t.id, i);
      const prevTotal = lastTotal.current.get(t.id);
      if (prevTotal != null && prevTotal !== t.tot) pointsChanged = true;
      lastTotal.current.set(t.id, t.tot);
      const el = laneRefs.current.get(t.id);
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const prevTop = lastTop.current.get(t.id);
      if (prevTop != null && !reduced && Math.abs(prevTop - top) > 1) {
        el.style.transition = 'none';
        el.style.transform = `translateY(${prevTop - top}px)`;
        requestAnimationFrame(() => {
          el.style.transition = 'transform .6s cubic-bezier(.25,.8,.25,1)';
          el.style.transform = '';
        });
      }
      lastTop.current.set(t.id, top);
    });

    const newLeaderId = r[0]?.id;
    const leaderChanged = lastLeaderId.current !== undefined && lastLeaderId.current !== newLeaderId;
    lastLeaderId.current = newLeaderId;

    if (pointsChanged) audio.playSfx('points', { vary: true });
    // Don't stack effects: a leader change takes priority over a plain overtake in the same tick.
    if (leaderChanged) audio.playSfx('new-leader');
    else if (overtook.length) audio.playSfx('overtake', { vary: true });

    if (overtook.length) {
      setOvertaken((prev) => new Set([...prev, ...overtook]));
      const id = setTimeout(() => setOvertaken((prev) => {
        const next = new Set(prev);
        overtook.forEach((x) => next.delete(x));
        return next;
      }), 700);
      return () => clearTimeout(id);
    }
  }, [r]);

  useEffect(() => {
    try {
      engine.current = createLanes();
      engine.current.start(root.current!);
      setGl(true);
    } catch (e) {
      console.error('3D vehicles could not start', e);
      setGl(false);
    }
    return () => { engine.current?.dispose(); engine.current = null; };
  }, []);

  // Place each vehicle along its lane in proportion to its score.
  const place = () => {
    circuit.current?.querySelectorAll<HTMLElement>('.mover').forEach((m) => {
      const p = +(m.dataset.p || 0), w = (m.parentElement as HTMLElement).clientWidth, rw = (m.firstElementChild as HTMLElement).offsetWidth;
      const x = Math.max(0, p * (w - rw - 40));
      m.style.transform = `translateX(${x}px)`;
      const sl = m.parentElement?.querySelector<HTMLElement>('.slime');
      if (sl) sl.style.width = x + 20 + 'px';
    });
  };
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(place));
    return () => cancelAnimationFrame(id);
  });
  useEffect(() => {
    let t = 0;
    const onResize = () => { clearTimeout(t); t = window.setTimeout(place, 200); };
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  return (
    <section className="page on" id="race" ref={root}>
      <div className="pill-bar">
        <PillLink href="#teams" label="Teams" />
        <PillLink href="#countdown" label="Home" clearHash />
      </div>
      <div className="r-wrap">
        <div className="r-top">
          <div className="r-title">
            <Svg className="r-flag" html={IC.flag} />
            <h2>Christmas <em>Grand Prix</em></h2>
            {state.title && <span className="r-event">{state.title}</span>}
          </div>
          <div className="r-hero" aria-hidden="true">
            <Svg className="r-scene" html={IC.scene} />
            {gl && <canvas className="veh hero" data-k="santa" data-c="#d42a2a" data-n="1" data-end="1e15" data-view="hero" />}
          </div>
        </div>

        <div className="panel">
          <Svg className="pt pt-l" html={IC.trees} />
          <Svg className="pt pt-r" html={IC.trees} />
          <div className="circuit" ref={circuit}>
            {!r.length && <div className="empty">No teams yet. Add them in the control room.</div>}
            {r.map((t, i) => {
              const k = K[i];
              const sleeping = k === 'koala' || k === 'koalaB';
              const zero = anyScore && t.tot <= 0;
              const cls = !zero && RK[i] === 1 && anyScore ? 'lead' : !zero && RK[i] === 2 ? 'second' : '';
              const trail = k === 'f1' || k === 'bike' || k === 'cycle';
              const end = (startedAt.current.get(t.id)?.at ?? now) + DURATION[k] * 1000 + 300;
              const tie = rankCounts[RK[i]] > 1;
              const gap = anyScore && RK[i] !== 1 ? t.tot - leaderTot : 0;
              return (
                <div
                  className={`lane${overtaken.has(t.id) ? ' overtake' : ''}`}
                  key={t.id}
                  data-r={RK[i]}
                  data-z={zero ? '1' : undefined}
                  ref={(el) => { if (el) laneRefs.current.set(t.id, el); else laneRefs.current.delete(t.id); }}
                >
                  <div className={`who ${cls}`}>
                    {cls === 'lead' && <Svg className="cup" html={IC.trophy} />}
                    <span className="dot" style={{ color: t.color, background: t.color }} />
                    <span className="rk">{zero ? '–' : tie ? `T${RK[i]}` : RK[i]}</span>
                    <span className="tn">{t.name}</span>
                    <span className="tt">{t.tot}</span>
                    {gap !== 0 && <span className="gap">{`−${Math.abs(gap)}`}</span>}
                  </div>
                  <div className="track" style={{ ['--tc' as string]: t.color }}>
                    {k === 'snail' && <span className="slime" />}
                    <span className="finish" aria-hidden="true" />
                    <div className="mover" style={{ ['--d' as string]: `${DURATION[k]}s` }} data-p={(t.tot / max).toFixed(4)}>
                      <div className={`rider k-${k}`}>
                        {trail && <span className="trail" />}
                        {gl === false
                          ? <span dangerouslySetInnerHTML={{ __html: veh(k, t.color, RK[i]) }} />
                          : <canvas className="veh" role="img" aria-label={KIND_LABEL[k]} data-k={k} data-c={t.color} data-n={RK[i]} data-end={end} />}
                        <span className="shd" />
                        {sleeping && <span className="zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="board">
          <div className="b-head">
            <Svg html={IC.trophy} />
            <h3>Scores by task</h3>
            <span className="b-line" />
            <Svg className="b-flag" html={IC.flag2} />
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Rank</th><th>Team</th>
                  {state.tasks.map((k, j) => (
                    <th key={k.id}><Svg className="ti" html={TI[j % TI.length]} />{k.name}</th>
                  ))}
                  <th className="tc">Total</th>
                </tr>
              </thead>
              <tbody>
                {r.map((t, i) => (
                  <tr key={t.id}>
                    <td data-l="Rank"><span className={`md m${Math.min(RK[i], 4)}`}>{RK[i]}</span></td>
                    <td data-l="Team"><span className="dot" style={{ color: t.color, background: t.color }} />{t.name}</td>
                    {state.tasks.map((k) => {
                      const v = +(state.scores[t.id]?.[k.id] ?? 0) || 0;
                      const colScores = r.map((x) => +(state.scores[x.id]?.[k.id] ?? 0) || 0);
                      const colMax = Math.max(...colScores);
                      const hasAny = colMax > 0;
                      const best = hasAny && v === colMax;
                      return (
                        <td key={k.id} data-l={k.name} className={best ? 'best' : ''}>
                          {hasAny ? (best ? <><Svg className="ti best-ic" html={IC.trophy} />{v}</> : v) : '–'}
                        </td>
                      );
                    })}
                    <td className="tc" data-l="Total"><span className={`tp${RK[i] === 1 && t.tot > 0 ? ' g' : RK[i] === 2 && t.tot > 0 ? ' s' : ''}`}>{t.tot}</span></td>
                  </tr>
                ))}
                {!r.length && <tr><td colSpan={3}>No teams yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <Svg className="r-ground" html={IC.ground} />
    </section>
  );
}
