import { useEffect, useRef } from 'react';

type P = { x: number; y: number; vx: number; vy: number; l: number; s: number; r: number; k: 'f' | 'ring' };
let burstFn: (x: number, y: number) => void = () => {};
/** Throw a puff of snowflakes at a screen point (used by the Control room's "Add points"). */
export const burst = (x: number, y: number) => burstFn(x, y);

const IDLE_MS = 3000;

/** Glowing cursor ring with a snowflake trail, click bursts, and light snowfall on the race screen. */
export default function Effects({ snow, idleFade, behind }: { snow: boolean; idleFade?: boolean; behind?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const cur = useRef<HTMLDivElement>(null);
  const snowRef = useRef(snow);
  snowRef.current = snow;
  const idleFadeRef = useRef(idleFade);
  idleFadeRef.current = idleFade;

  // A page that doesn't idle-fade (e.g. navigating from Race back to Countdown) must never
  // inherit a stuck "idle" state left over from a page that does.
  useEffect(() => { if (!idleFade) document.body.classList.remove('idle-chrome'); }, [idleFade]);

  useEffect(() => {
    const c = cv.current!, x = c.getContext('2d')!, ring = cur.current!;
    let P: P[] = [], mx = -99, my = -99, cx = -99, cy = -99, lx = 0, ly = 0, raf = 0, idleTimer = 0;
    const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
    if (fine) { document.body.classList.add('fx'); ring.style.display = 'block'; }
    const size = () => {
      c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      x.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    };
    size();
    const flakes = Array.from({ length: 110 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1 + Math.random() * 2.4, v: 0.4 + Math.random() * 1.1, o: Math.random() * 6 }));
    burstFn = (X, Y) => {
      for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4; P.push({ x: X, y: Y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 1, s: 3 + Math.random() * 5, r: a, k: 'f' }); }
      P.push({ x: X, y: Y, vx: 0, vy: 0, l: 1, s: 0, r: 0, k: 'ring' });
    };
    const wakeIdle = () => {
      if (!idleFadeRef.current) return;
      document.body.classList.remove('idle-chrome');
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => { if (idleFadeRef.current) document.body.classList.add('idle-chrome'); }, IDLE_MS);
    };
    const onMove = (e: MouseEvent) => {
      mx = e.clientX; my = e.clientY;
      if (Math.hypot(mx - lx, my - ly) > 14) { lx = mx; ly = my; P.push({ x: mx, y: my, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.2 + 0.3, l: 1, s: 3 + Math.random() * 4, r: Math.random() * 6, k: 'f' }); }
      ring.classList.toggle('big', !!(e.target as Element)?.closest?.('a,button,input,select,.track,.sleigh-hot'));
      wakeIdle();
    };
    const onDown = (e: MouseEvent) => burstFn(e.clientX, e.clientY);
    const onTouch = () => wakeIdle();
    const onKey = () => wakeIdle();
    if (idleFadeRef.current) wakeIdle();
    const flake = (p: P) => {
      x.save(); x.translate(p.x, p.y); x.rotate(p.r);
      x.strokeStyle = `rgba(220,245,255,${p.l})`; x.lineWidth = 1.4; x.beginPath();
      for (let i = 0; i < 3; i++) { x.rotate(Math.PI / 3); x.moveTo(-p.s, 0); x.lineTo(p.s, 0); }
      x.stroke(); x.restore();
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      x.clearRect(0, 0, innerWidth, innerHeight);
      cx += (mx - cx) * 0.22; cy += (my - cy) * 0.22;
      ring.style.transform = `translate(${cx}px,${cy}px)`;
      if (snowRef.current) {
        x.fillStyle = 'rgba(255,255,255,.6)';
        for (const f of flakes) {
          f.y += f.v; f.o += 0.01; f.x += Math.sin(f.o) * 0.4;
          if (f.y > innerHeight) { f.y = -5; f.x = Math.random() * innerWidth; }
          x.beginPath(); x.arc(f.x, f.y, f.r, 0, 7); x.fill();
        }
      }
      P = P.filter((p) => p.l > 0);
      for (const p of P) {
        if (p.k === 'ring') { p.l -= 0.03; x.strokeStyle = `rgba(127,233,255,${p.l})`; x.lineWidth = 2; x.beginPath(); x.arc(p.x, p.y, (1 - p.l) * 70, 0, 7); x.stroke(); continue; }
        p.x += p.vx; p.y += p.vy; p.r += 0.05; p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.05; p.l -= 0.018; flake(p);
      }
    };
    loop();
    addEventListener('resize', size);
    addEventListener('mousemove', onMove);
    addEventListener('mousedown', onDown);
    addEventListener('touchstart', onTouch);
    addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      removeEventListener('resize', size);
      removeEventListener('mousemove', onMove);
      removeEventListener('mousedown', onDown);
      removeEventListener('touchstart', onTouch);
      removeEventListener('keydown', onKey);
      document.body.classList.remove('fx', 'idle-chrome');
    };
  }, []);

  return (
    <>
      <canvas id="fx" className={behind ? 'behind' : ''} ref={cv} aria-hidden="true" />
      <div id="cur" ref={cur} />
    </>
  );
}
