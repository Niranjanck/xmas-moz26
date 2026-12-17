/**
 * Christmas photo frames, drawn on a canvas in the visitor's browser.
 * Nothing is uploaded: the photo is decoded, framed and exported locally.
 */
import santaGirlUrl from './assets/santa-girl.png';
import santaBoyUrl from './assets/santa_boy.png';
import momentsOverlayUrl from './assets/happy-moments-overlay.png';

export type FrameStyle = 'santa' | 'santaBoy' | 'moments';

/** A detected face, in source-photo pixels. */
export interface FaceBox { x: number; y: number; w: number; h: number }

export const FRAME_STYLES: { id: FrameStyle; label: string }[] = [
  { id: 'moments', label: 'Happy Moments' },
  { id: 'santa', label: 'Santa girl' },
  { id: 'santaBoy', label: 'Santa boy' },
];

export interface FrameOptions {
  style: FrameStyle;
  /** 1 = fill the window, up to 3 = zoom in */
  zoom: number;
  /** Where the photo sits inside its window: 0 = left/top edge, 0.5 = centred, 1 = right/bottom edge */
  panX: number;
  panY: number;
  /** Where the face is in the photo; only the Santa girl/boy frames use it (they show just the face) */
  face: FaceBox | null;
}

/** Instagram's 4:5 portrait feed photo */
export const OUT_W = 1080;
export const OUT_H = 1350;

const GOLD = '#ffd166';

/** Small seeded generator so a frame looks the same every time it is re-drawn. */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  c.save(); c.translate(x, y); c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath(); c.fill(); c.restore();
}

/** Draws the snowy-night backdrop that sits behind the Santa girl artwork. */
function band(c: CanvasRenderingContext2D, W: number, H: number) {
  const r = rng(7);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1630'); g.addColorStop(1, '#22307a');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) star(c, r() * W, r() * H, 3 + r() * 6, i % 3 ? 'rgba(255,255,255,.8)' : GOLD);
  for (let i = 0; i < 90; i++) {
    const rad = 1.5 + r() * 4;
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, rad * 2.4);
    const px = r() * W, py = r() * H;
    c.save(); c.translate(px, py);
    sg.addColorStop(0, 'rgba(255,255,255,.95)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(0, 0, rad * 2.4, 0, Math.PI * 2); c.fill(); c.restore();
  }
  c.strokeStyle = GOLD; c.lineWidth = 5; roundRect(c, 14, 14, W - 28, H - 28, 10); c.stroke();
}

const loadImg = (el: HTMLImageElement, url: string) => new Promise<void>(res => { el.onload = () => res(); el.onerror = () => res(); el.src = url; });

/* ---------- Santa girl / Santa boy: the photo's face shows through the character's blank face ---------- */
const santaImg = new Image();
const santaBoyImg = new Image();
/* ---------- Happy Moments: the brand overlay (snow, logo, footer) PNG, drawn on top of the photo ---------- */
const momentsImg = new Image();
/** Resolves once the frame artwork is decoded (frames can be drawn before this, minus the artwork). */
export const assetsReady: Promise<void> = Promise.all([loadImg(santaImg, santaGirlUrl), loadImg(santaBoyImg, santaBoyUrl), loadImg(momentsImg, momentsOverlayUrl)]).then(() => {});
/** The face hole in the 1080x1350 artwork (slightly oversized so the photo tucks under the hair and collar), one per Santa style. */
const SANTA_WIN: Record<'santa' | 'santaBoy', { x: number; y: number; w: number; h: number }> = {
  santa: { x: 335, y: 326, w: 376, h: 336 },
  santaBoy: { x: 341, y: 323, w: 367, h: 330 },
};
const santaArt = (style: 'santa' | 'santaBoy') => (style === 'santaBoy' ? santaBoyImg : santaImg);
/**
 * The hole's shape is wherever the artwork is transparent, but generated art sometimes has small stray
 * transparent specks elsewhere (a gap near a hand or collar) that aren't the face hole. Flood-fill from the
 * canvas edges to find the real background, then of what's left (the "interior" transparent blobs) keep only
 * the largest connected one as the hole — everything else is patched opaque in the mask so it can't leak the photo.
 * Built once per style, lazily, once the artwork has decoded.
 */
const holeMasks: Partial<Record<'santa' | 'santaBoy', HTMLCanvasElement>> = {};
function holeMask(style: 'santa' | 'santaBoy', W: number, H: number): HTMLCanvasElement | null {
  const img = santaArt(style);
  if (!img.complete || !img.naturalWidth) return null;
  let m = holeMasks[style];
  if (!m) {
    m = document.createElement('canvas'); m.width = W; m.height = H;
    const mc = m.getContext('2d')!;
    mc.drawImage(img, 0, 0, W, H);
    const id = mc.getImageData(0, 0, W, H);
    const total = W * H;
    const transparent = new Uint8Array(total);
    for (let p = 0, i = 3; p < total; p++, i += 4) transparent[p] = id.data[i] < 50 ? 1 : 0;

    const visited = new Uint8Array(total);
    const neighborsOf = (p: number) => {
      const x = p % W, y = (p / W) | 0;
      return [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
    };
    const flood = (seeds: number[]) => {
      const stack = seeds.filter(p => transparent[p] && !visited[p]);
      stack.forEach(p => (visited[p] = 1));
      while (stack.length) {
        const p = stack.pop()!;
        for (const np of neighborsOf(p)) if (np >= 0 && transparent[np] && !visited[np]) { visited[np] = 1; stack.push(np); }
      }
    };
    // the real background: anything transparent reachable from the canvas edge
    const border: number[] = [];
    for (let x = 0; x < W; x++) { border.push(x, (H - 1) * W + x); }
    for (let y = 0; y < H; y++) { border.push(y * W, y * W + W - 1); }
    flood(border);

    // whatever transparency is left is enclosed by opaque art — find its connected blobs, keep only the biggest (the face hole)
    const compId = new Int32Array(total).fill(-1);
    const compSizes: number[] = [];
    for (let p = 0; p < total; p++) {
      if (!transparent[p] || visited[p] || compId[p] !== -1) continue;
      let size = 0;
      const stack = [p]; compId[p] = compSizes.length;
      while (stack.length) {
        const cp = stack.pop()!; size++;
        for (const np of neighborsOf(cp)) if (np >= 0 && transparent[np] && !visited[np] && compId[np] === -1) { compId[np] = compSizes.length; stack.push(np); }
      }
      compSizes.push(size);
    }
    let hole = -1;
    compSizes.forEach((size, i) => { if (hole === -1 || size > compSizes[hole]) hole = i; });

    for (let p = 0, i = 3; p < total; p++, i += 4) id.data[i] = compId[p] === hole ? 255 : 0;
    mc.putImageData(id, 0, 0);
    holeMasks[style] = m;
  }
  return m;
}
/** The person's own skin colour (median of cheek and forehead patches), so the edge of the face blends into the head. */
function skinTone(src: CanvasImageSource & { width: number; height: number }, face: FaceBox | null): string {
  const box = face ?? { x: src.width * 0.3, y: src.height * 0.3, w: src.width * 0.4, h: src.height * 0.4 };
  const patches = [[0.18, 0.5, 0.22, 0.22], [0.6, 0.5, 0.22, 0.22], [0.36, 0.08, 0.28, 0.14]]; // left cheek, right cheek, forehead
  const t = document.createElement('canvas'); t.width = 12 * patches.length; t.height = 12;
  const tc = t.getContext('2d', { willReadFrequently: true })!;
  patches.forEach(([px, py, pw, ph], i) => tc.drawImage(src, box.x + box.w * px, box.y + box.h * py, box.w * pw, box.h * ph, i * 12, 0, 12, 12));
  const d = tc.getImageData(0, 0, t.width, t.height).data, ch: number[][] = [[], [], []];
  for (let i = 0; i < d.length; i += 4) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
  return `rgb(${med(ch[0])},${med(ch[1])},${med(ch[2])})`;
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The part of the photo that fills the face hole: the detected face (or the whole photo, if none was found), then zoom and drag. */
function santaRegion(src: { width: number; height: number }, win: { x: number; y: number; w: number; h: number }, o: Pick<FrameOptions, 'face' | 'zoom' | 'panX' | 'panY'>) {
  const ar = win.w / win.h;
  let rw: number, rh: number, cx: number, cy: number;
  if (o.face) {
    rw = Math.max(o.face.w / 0.7, (o.face.h * ar) / 0.84); rh = rw / ar;
    cx = o.face.x + o.face.w / 2; cy = o.face.y + o.face.h / 2 - rh * 0.03;
  } else {
    const k = Math.max(win.w / src.width, win.h / src.height);
    rw = win.w / k; rh = win.h / k; cx = src.width / 2; cy = src.height / 2;
  }
  const z = clamp(o.zoom, 1, 3); rw /= z; rh /= z;
  const fit = Math.min(1, src.width / rw, src.height / rh); rw *= fit; rh *= fit;
  cx += (clamp(o.panX, 0, 1) - 0.5) * rw; cy += (clamp(o.panY, 0, 1) - 0.5) * rh;
  return { sx: clamp(cx - rw / 2, 0, src.width - rw), sy: clamp(cy - rh / 2, 0, src.height - rh), sw: rw, sh: rh };
}

function renderSanta(c: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number }, o: FrameOptions & { style: 'santa' | 'santaBoy' }) {
  band(c, W, H);
  // a snowy drift to stand on
  c.save(); c.fillStyle = '#f4f9ff'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 24; c.shadowOffsetY = -6;
  c.beginPath(); c.ellipse(W / 2, H - 6, W * 0.46, 78, 0, 0, Math.PI * 2); c.fill(); c.restore();
  // just the face, behind the artwork
  const win = SANTA_WIN[o.style], img = santaArt(o.style);
  const r = santaRegion(src, win, o), { x, y, w, h } = win;
  // their skin tone underneath, then the photo on top, both faded out toward the same edge so neither shows as a hard square past the artwork's hole
  const f = document.createElement('canvas'); f.width = w; f.height = h;
  const fc = f.getContext('2d')!;
  fc.fillStyle = skinTone(src, o.face); fc.fillRect(0, 0, w, h);
  fc.imageSmoothingQuality = 'high';
  fc.drawImage(src, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
  // mask to the artwork's own hole shape (its inverted alpha), pixel-exact against the hairline/jaw instead of an approximate oval or rect
  const mask = holeMask(o.style, W, H);
  if (mask) { fc.globalCompositeOperation = 'destination-in'; fc.drawImage(mask, x, y, w, h, 0, 0, w, h); }
  c.drawImage(f, x, y);
  if (img.complete && img.naturalWidth) c.drawImage(img, 0, 0, W, H);
}

/* ---------- Happy Moments: full-bleed photo under the mozilor Instagram-story overlay PNG ---------- */
/** The overlay's native size is an Instagram story (9:16), not the 4:5 feed photo the other frame uses. */
export const MOMENTS_W = 1080;
export const MOMENTS_H = 1920;

function renderMoments(c: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number }, o: FrameOptions) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  // photo: full-bleed cover-crop, zoom and drag around its centre
  const m = photoFit(src, o);
  const px = Math.min(1, Math.max(0, o.panX)), py = Math.min(1, Math.max(0, o.panY));
  c.save(); c.imageSmoothingQuality = 'high';
  c.drawImage(src, -m.overX * px, -m.overY * py, m.dw, m.dh);
  c.restore();

  if (momentsImg.complete && momentsImg.naturalWidth) c.drawImage(momentsImg, 0, 0, W, H);
}

/** Size of the photo as drawn, and how far it overflows its window (the room available for dragging), in output pixels. */
export function photoFit(src: { width: number; height: number }, o: Pick<FrameOptions, 'zoom' | 'style'>) {
  // Santa girl/boy: dragging moves the face window's view by one window width across the whole range
  if (o.style === 'santa' || o.style === 'santaBoy') { const win = SANTA_WIN[o.style]; return { dw: win.w, dh: win.h, overX: win.w, overY: win.h }; }
  // Happy Moments: the photo is full-bleed behind the story-sized overlay
  const k = Math.max(MOMENTS_W / src.width, MOMENTS_H / src.height) * Math.min(3, Math.max(1, o.zoom));
  const dw = src.width * k, dh = src.height * k;
  return { dw, dh, overX: Math.max(0, dw - MOMENTS_W), overY: Math.max(0, dh - MOMENTS_H) };
}

/** Renders a framed photo onto a fresh canvas. `src` is any decoded image. */
export function renderFramed(src: CanvasImageSource & { width: number; height: number }, o: FrameOptions): HTMLCanvasElement {
  const isMoments = o.style === 'moments';
  const W = isMoments ? MOMENTS_W : OUT_W, H = isMoments ? MOMENTS_H : OUT_H;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  if (o.style === 'santa' || o.style === 'santaBoy') { renderSanta(c, W, H, src, o as FrameOptions & { style: 'santa' | 'santaBoy' }); return cv; }
  renderMoments(c, W, H, src, o);
  return cv;
}

/** Decodes a picked file, honouring the camera's rotation. Throws a friendly Error if the browser can't read it. */
export async function loadPhoto(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name)) throw new Error('Please choose a photo (JPG, PNG or WebP).');
  if (file.size > 40 * 1024 * 1024) throw new Error('That photo is too large. Please pick one under 40 MB.');
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      return await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error(/hei[cf]/i.test(file.type + file.name)
          ? 'This browser cannot open HEIC photos. Try Safari, or export the photo as JPG first.'
          : 'This file could not be read as a photo. Try a JPG or PNG.'));
        im.src = url;
      });
    } finally { setTimeout(() => URL.revokeObjectURL(url), 10_000); }
  }
}
