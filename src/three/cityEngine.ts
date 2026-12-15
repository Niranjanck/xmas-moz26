import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeWorld } from './world';
import { fetchSleighWinners } from '../gameLeader';

export interface CityEngine {
  start(): void;
  stop(): void;
  dispose(): void;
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
    fetchSleighWinners().then(({ fake, real }) => {
      if (fake) W.sleighReveal(fake.name, fake.score, real?.name, real?.score);
      else W.sleighCancel();
    }).catch(() => W.sleighCancel()).finally(() => { fetching = false; });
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

  return {
    start() { if (run) return; run = true; size(); last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { run = false; cancelAnimationFrame(raf); },
    dispose() {
      run = false; cancelAnimationFrame(raf);
      removeEventListener('resize', size);
      removeEventListener('mousemove', onMove);
      removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onPMove);
      canvas.removeEventListener('pointerleave', onLeave);
      composer.dispose();
      renderer.dispose();
    },
  };
}
