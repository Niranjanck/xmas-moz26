import { useEffect, useRef, useState } from 'react';
import type { State } from '../store';
import { parseLocal } from '../ranking';
import { setCountdownTarget } from '../three/world';
import { createCity, type CityEngine } from '../three/cityEngine';
import PillLink from './PillLink';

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

  useEffect(() => {
    setCountdownTarget(() => targetRef.current);
    try {
      engine.current = createCity(canvas.current!);
      engine.current.start();
      setGl(true);
    } catch (e) {
      console.error('3D town could not start', e);
      setGl(false);
    }
    return () => { engine.current?.dispose(); engine.current = null; };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('gl3d', gl === true);
    return () => document.body.classList.remove('gl3d');
  }, [gl]);

  const d = Math.max(0, target.getTime() - now);
  const done = d <= 0;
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
      <PillLink href="#race" label="Team score" />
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
