import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeWorld, onSleighLap, onSleighHidden, onSleighArrived, onSleighDepart } from './world';
import { fetchSleighWinners } from '../gameLeader';
import { audio } from '../audio';

export interface CityEngine {
  start(): void;
  stop(): void;
  dispose(): void;
  /** Attaches sleigh-bells as positional audio on the sleigh: loops while it's flying across the sky in the background, pausing when it's out of view or breaking formation for the reveal. */
  attachSleighBells(buffer: AudioBuffer): void;
  /** Attaches the continuous travel whoosh as positional audio: plays from the click, through the swoop in (quiet far away, louder as it nears — THREE's panner handles that for free) and through the departure swoop back out, stopping once it's back in the background loop. */
  attachSleighTravel(buffer: AudioBuffer): void;
}

/** The countdown's 3D Christmas Eve town: renderer, post-processing, camera and pointer play with the cloud digits. */
export function createCity(canvas: HTMLCanvasElement): CityEngine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let pr = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(pr);

  const W = makeWorld(THREE);
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  W.envMats.forEach((m: THREE.MeshStandardMaterial) => { m.envMap = env; m.envMapIntensity = 0.35; m.needsUpdate = true; });

  // Sleigh bells: positional audio attached to the sleigh, so it pans/fades with its position.
  // THREE.AudioListener runs on three.js's own AudioContext — a separate graph from audio.ts's
  // master gain — so mute/volume have to be mirrored onto it explicitly, or they'd do nothing here.
  const listener = new THREE.AudioListener();
  W.camera.add(listener);
  const syncListenerVolume = () => {
    const s = audio.getSnapshot();
    listener.setMasterVolume(s.muted ? 0 : s.sfxVolume);
  };
  syncListenerVolume();
  const unsubAudio = audio.subscribe(syncListenerVolume);
  let sleighBells: THREE.PositionalAudio | null = null;
  // Continuous travel whoosh: same positional trick, but tuned for a steeper far/near falloff —
  // quiet circling the sky, loud as it swoops in, so the volume itself tracks the motion.
  let sleighTravel: THREE.PositionalAudio | null = null;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(W.scene, W.camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.95, 0.55, 0.78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'uniform sampler2D tDiffuse;uniform float time;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}' +
      'void main(){vec2 c=vUv-.5;float d=length(c);vec2 o=c*d*.0035;vec3 col=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);' +
      'float l=dot(col,vec3(.299,.587,.114));col=mix(col*vec3(.9,.98,1.08),col*vec3(.98,1.0,1.03),smoothstep(.15,.75,l));' +
      'col*=mix(1.,smoothstep(.95,.25,d),.75);col+=(h(vUv*vec2(1731.,977.)+fract(time))-.5)*.045;gl_FragColor=vec4(col,1.);}',
  });
  composer.addPass(film);

  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    W.camera.aspect = w / h;
    W.camera.fov = w < 700 ? 74 : 58;
    W.camera.updateProjectionMatrix();
    W.CT.aspect = w / h;
    W.CT.px = (h * Math.min(devicePixelRatio, pr || 1)) / (2 * Math.tan((W.camera.fov * Math.PI) / 360));
  };

  // pointer: steer the camera, click the sleigh to call the total leader, click or drag the cloud digits, click empty sky for a gust of snow
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = false;
  let lastL: THREE.Vector3 | null = null;
  const toLocal = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, W.camera);
    return W.CT.local(ray.ray) as THREE.Vector3 | null;
  };
  const onMove = (e: MouseEvent) => W.mouse((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  let fetching = false;
  const summon = () => {
    if (fetching) return;
    if (W.sleighParked()) { W.sleighRelease(); return; }
    fetching = true;
    canvas.classList.add('sleigh-hot');
    W.sleighNotice();
    // Start the continuous travel sound right on the click itself — it's still far off in its
    // background loop at this point, so it's naturally quiet (distance attenuation), and it's
    // already running by the time the swoop-in actually starts.
    if (sleighTravel && !sleighTravel.isPlaying) sleighTravel.play();
    fetchSleighWinners().then(({ fake, real }) => {
      if (fake) W.sleighReveal(fake.name, fake.score, real?.name, real?.score);
      else { W.sleighCancel(); if (sleighTravel?.isPlaying) sleighTravel.pause(); }
    }).catch(() => { W.sleighCancel(); if (sleighTravel?.isPlaying) sleighTravel.pause(); }).finally(() => { fetching = false; });
  };
  const onDown = (e: PointerEvent) => {
    const l = toLocal(e);
    if (W.sleighHit(ray.ray)) { summon(); return; }
    down = true; lastL = l; if (l) W.CT.blast(l); else W.gust();
  };
  const onPMove = (e: PointerEvent) => {
    const l = toLocal(e);
    const onSleigh = !!W.sleighHit(ray.ray);
    canvas.classList.toggle('sleigh-hot', onSleigh || fetching);
    if (onSleigh) return;
    canvas.style.cursor = l ? 'grab' : '';
    if (!l) { lastL = null; return; }
    if (down && lastL) W.CT.drag(l, l.x - lastL.x, l.y - lastL.y); else W.CT.hover(l);
    lastL = l;
  };
  const onUp = () => { down = false; };
  const onLeave = () => { lastL = null; canvas.classList.remove('sleigh-hot'); };
  addEventListener('resize', size);
  addEventListener('mousemove', onMove);
  addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onPMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.style.touchAction = 'pan-y';

  let run = false, raf = 0, last = performance.now(), acc = 0, fr = 0;
  const t0 = last;
  const frame = (now: number) => {
    if (!run) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    const t = Math.max(0, (now - t0) / 1000);
    W.update(t, dt);
    film.uniforms.time.value = t;
    composer.render();
    // keep it smooth on slower PCs by lowering resolution
    acc += dt; fr++;
    if (fr === 90) {
      if (acc / fr > 0.03 && pr > 0.75) { pr = Math.max(0.75, pr - 0.25); renderer.setPixelRatio(pr); size(); }
      acc = 0; fr = 0;
    }
  };

  onSleighLap(() => {
    if (sleighBells && !sleighBells.isPlaying) {
      // A little variation each time the loop restarts, so repeated laps don't sound identical.
      sleighBells.setPlaybackRate(1 + (Math.random() * 2 - 1) * 0.05);
      sleighBells.setVolume(1 + (Math.random() * 2 - 1) * 0.1);
      sleighBells.play();
    }
    // Back in the steady background loop — the approach/departure travel sound has nothing left to do.
    if (sleighTravel && sleighTravel.isPlaying) sleighTravel.pause();
  });
  onSleighHidden(() => { if (sleighBells && sleighBells.isPlaying) sleighBells.pause(); });
  // The sleigh snapping into the parked spot: cut the travel whoosh and play a braking/skid stop,
  // right as it actually arrives — the swoop-in itself can take several seconds after the click.
  onSleighArrived(() => {
    if (sleighTravel && sleighTravel.isPlaying) sleighTravel.pause();
    audio.playSfx('sleigh-brake', { minIntervalMs: 0 });
  });
  // Clicked again while parked: it sets off, so the travel whoosh resumes for the departure swoop.
  onSleighDepart(() => { if (sleighTravel && !sleighTravel.isPlaying) sleighTravel.play(); });

  return {
    start() { if (run) return; run = true; size(); last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { run = false; cancelAnimationFrame(raf); },
    attachSleighBells(buffer: AudioBuffer) {
      if (sleighBells) return;
      sleighBells = new THREE.PositionalAudio(listener);
      sleighBells.setBuffer(buffer);
      sleighBells.setRefDistance(20);
      sleighBells.setRolloffFactor(1.5);
      sleighBells.setLoop(true);
      W.santa.add(sleighBells);
    },
    attachSleighTravel(buffer: AudioBuffer) {
      if (sleighTravel) return;
      sleighTravel = new THREE.PositionalAudio(listener);
      sleighTravel.setBuffer(buffer);
      sleighTravel.setRefDistance(12);
      sleighTravel.setRolloffFactor(2.4);
      sleighTravel.setLoop(true);
      W.santa.add(sleighTravel);
    },
    dispose() {
      run = false; cancelAnimationFrame(raf);
      removeEventListener('resize', size);
      removeEventListener('mousemove', onMove);
      removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onPMove);
      canvas.removeEventListener('pointerleave', onLeave);
      sleighBells?.disconnect();
      sleighTravel?.disconnect();
      unsubAudio();
      W.camera.remove(listener);
      composer.dispose();
      renderer.dispose();
    },
  };
}
