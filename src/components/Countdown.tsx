import { useEffect, useRef, useState } from 'react';
import type { State } from '../store';
import { parseLocal } from '../ranking';
import { setCountdownTarget, triggerTreeFlash } from '../three/world';
import { createCity, type CityEngine } from '../three/cityEngine';
import PillLink from './PillLink';
import { audio, useAudioState } from '../audio';

const pad = (n: number) => String(n).padStart(2, '0');

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

/**
 * Countdown screen: the 3D town with the countdown written in clouds.
 * If the computer can't run 3D, glowing number tiles are shown instead.
 */
export default function Countdown({ state }: { state: State }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<CityEngine | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  const target = parseLocal(state.event);
  const targetRef = useRef(target);
  targetRef.current = target;
  const now = useNow(1000);
  const d = Math.max(0, target.getTime() - now);
  const done = d <= 0;

  useEffect(() => {
    setCountdownTarget(() => targetRef.current);
    try {
      const e = createCity(canvas.current!);
      engine.current = e;
      e.start();
      setGl(true);
    } catch (e) {
      console.error('3D town could not start', e);
      setGl(false);
    }
    return () => { engine.current?.dispose(); engine.current = null; };
  }, []);

  // Sleigh bells: positional audio attached to the sleigh, replayed once per lap (see world.ts's onSleighLap).
  // Sleigh travel: continuous positional whoosh for the click->arrival swoop and departure swoop.
  // Both deferred until sound is actually enabled — getBuffer() is a no-op before that.
  const { started } = useAudioState();
  useEffect(() => {
    if (!started || !engine.current) return;
    const e = engine.current;
    audio.getBuffer('sleigh-bells').then((buf) => { if (buf && engine.current === e) e.attachSleighBells(buf); });
    audio.getBuffer('sleigh-travel').then((buf) => { if (buf && engine.current === e) e.attachSleighTravel(buf); });
  }, [started]);

  useEffect(() => {
    document.body.classList.toggle('gl3d', gl === true);
    return () => document.body.classList.remove('gl3d');
  }, [gl]);

  // A little ambient life: cloud-tree twinkle every 20-40s, paired with a matching light flash on
  // the tree itself (world.ts's triggerTreeFlash). Sleigh bells are handled above.
  useEffect(() => {
    let t = 0;
    const schedule = () => {
      t = window.setTimeout(() => {
        audio.playSfx('tree-twinkle', { volume: 0.4, vary: true });
        triggerTreeFlash();
        schedule();
      }, 20000 + Math.random() * 20000);
    };
    schedule();
    return () => clearTimeout(t);
  }, []);

  // Last 10 seconds: the music swells a little, a tick each second a touch louder; at zero, the
  // music ducks briefly to make room for sfx-final-bell, then eases back up.
  const prevSecs = useRef<number | null>(null);
  const prevDone = useRef(false);
  useEffect(() => {
    const secsLeft = Math.ceil(d / 1000);
    if (!prevDone.current) {
      const inSwell = secsLeft >= 1 && secsLeft <= 10;
      audio.setCountdownSwell(inSwell);
      if (inSwell && prevSecs.current !== secsLeft) {
        audio.playSfx('tick', { volume: 0.3 + (10 - secsLeft) * 0.05, vary: true });
      }
      if (done) { audio.duckForFinalBell(); audio.playSfx('final-bell', { volume: 1, minIntervalMs: 0 }); }
    }
    prevSecs.current = secsLeft;
    prevDone.current = done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, done]);

  const parts: [string, number][] = [
    ['Days', Math.floor(d / 864e5)],
    ['Hours', Math.floor(d / 36e5) % 24],
    ['Minutes', Math.floor(d / 6e4) % 60],
    ['Seconds', Math.floor(d / 1e3) % 60],
  ];

  return (
    <section className="page on" id="countdown">
      <canvas id="city" ref={canvas} aria-hidden="true" />
      {gl === false && <div className="nogl" />}
      <div className="pill-bar">
        <PillLink href="#teams" label="Teams" />
        <PillLink href="#race" label="Team score" />
        <PillLink href="#frame" label="Frame your photo" />
        <PillLink href="#letters" label="Wishes wall" />
      </div>
      <div className="cd-ui">
        <div className="cd-top"><h1 className="sr">{state.title || 'Christmas Celebration'}</h1></div>
        <div>
          {!done && (
            <div className="clock" role="timer" aria-live="off">
              {parts.map(([label, v]) => (
                <div className="cell" key={label}>
                  <span className="num tick" key={v}>{pad(v)}</span>
                  <span className="lbl">{label}</span>
                </div>
              ))}
            </div>
          )}
          {done && <div className="cd-done" style={{ display: 'block' }}>Let the celebration begin!<br />Merry Christmas</div>}
        </div>
        <div />
      </div>
    </section>
  );
}
