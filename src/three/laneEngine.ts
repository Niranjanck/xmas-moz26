import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeModels } from './models';

export interface LaneEngine {
  /** Render every `canvas.veh` inside `root` each frame. */
  start(root: HTMLElement): void;
  stop(): void;
  dispose(): void;
}

interface Inst { g: THREE.Group; anim(t: number, moving: boolean, dt: number): void; c: THREE.Vector3; s: THREE.Vector3 }

/**
 * One shared offscreen WebGL renderer draws each team's vehicle (F1 car, motorbike, bicycle, runner,
 * snail, koala, Santa) and copies the picture into that lane's own 2D canvas.
 * Canvases describe what to draw with data attributes: data-k (kind), data-c (colour), data-n (rank),
 * data-end (performance.now() time until which it is moving) and data-view="hero" for the header shot.
 */
export function createLanes(): LaneEngine {
  const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setClearColor(0, 0);
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.05;
  const sc = new THREE.Scene();
  sc.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
  sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3f4a, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 4, 3); sc.add(key);
  const fill = new THREE.DirectionalLight(0xbcd0ff, 0.7); fill.position.set(-3, 2, -2); sc.add(fill);

  const cam = new THREE.PerspectiveCamera(22, 2, 0.05, 100);
  const MD = makeModels(THREE);
  const cache = new Map<string, Inst>();
  const dir0 = new THREE.Vector3(0.22, 0.3, 1).normalize();
  const dirH = new THREE.Vector3(0.85, 0.38, 1).normalize();

  const inst = (k: string, c: string, n: string): Inst => {
    const keyS = `${k}|${c}|${n}`;
    const hit = cache.get(keyS);
    if (hit) return hit;
    const built = MD.build(k, c, n);
    sc.add(built.g);
    built.g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(built.g);
    const o: Inst = { ...built, c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) };
    cache.set(keyS, o);
    return o;
  };

  let run = false, raf = 0, root: HTMLElement | null = null, last = performance.now();
  const t0 = last;
  const frame = (now: number) => {
    if (!run || !root) return;
    raf = requestAnimationFrame(frame);
    const t = Math.max(0, (now - t0) / 1000), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    root.querySelectorAll<HTMLCanvasElement>('canvas.veh').forEach((cv) => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio, 2), W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const el = R.domElement;
      if (el.width !== W || el.height !== H) R.setSize(W, H, false);
      const o = inst(cv.dataset.k || 'f1', cv.dataset.c || '#ffffff', cv.dataset.n || '1');
      cache.forEach((x) => { x.g.visible = x === o; });
      o.anim(t, now < (+(cv.dataset.end || 0)), dt);
      cam.aspect = W / H;
      const vf = (cam.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
      const d = Math.max(o.s.x / 2 / Math.tan(hf), o.s.y / 2 / Math.tan(vf)) * 1.22 + o.s.z / 2;
      const hero = cv.dataset.view === 'hero';
      cam.position.copy(o.c).addScaledVector(hero ? dirH : dir0, d * (hero ? 0.92 : 1));
      cam.lookAt(o.c);
      cam.updateProjectionMatrix();
      R.render(sc, cam);
      const x = cv.getContext('2d');
      if (x) { x.clearRect(0, 0, W, H); x.drawImage(el, 0, 0); }
    });
  };

  return {
    start(r) { root = r; if (run) return; run = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { run = false; cancelAnimationFrame(raf); },
    dispose() { run = false; cancelAnimationFrame(raf); R.dispose(); },
  };
}
