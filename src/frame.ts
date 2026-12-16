/**
 * Christmas photo frames, drawn on a canvas in the visitor's browser.
 * Nothing is uploaded: the photo is decoded, framed and exported locally.
 */
import santaGirlUrl from './assets/santa-girl.png';

export type FrameStyle = 'classic' | 'candy' | 'snowy' | 'santa';

/** A detected face, in source-photo pixels. */
export interface FaceBox { x: number; y: number; w: number; h: number }

export const FRAME_STYLES: { id: FrameStyle; label: string }[] = [
  { id: 'classic', label: 'Lights & holly' },
  { id: 'candy', label: 'Candy cane' },
  { id: 'snowy', label: 'Snowy night' },
  { id: 'santa', label: 'Santa girl' },
];

export interface FrameOptions {
  style: FrameStyle;
  /** 1 = fill the window, up to 3 = zoom in */
  zoom: number;
  /** Where the photo sits inside its window: 0 = left/top edge, 0.5 = centred, 1 = right/bottom edge */
  panX: number;
  panY: number;
  /** Where the face is in the photo; only the Santa girl frame uses it (it shows just the face) */
  face: FaceBox | null;
  /** Text printed in the bottom plaque; empty = no plaque */
  caption: string;
}

/** Instagram's 4:5 portrait feed photo */
export const OUT_W = 1080;
export const OUT_H = 1350;
const BORDER = 88;
const CAPTION_H = 128;

const GOLD = '#ffd166';
const RED = '#c4122f';
const GREEN = '#1f8a4c';
const BULBS = ['#ffd166', '#ff5a6e', '#7fe9ff', '#46e39d'];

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

function holly(c: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) {
  c.save(); c.translate(x, y); c.rotate(rot);
  for (const a of [-0.9, 0, 0.9]) {
    c.save(); c.rotate(a);
    const g = c.createLinearGradient(0, 0, 0, -s);
    g.addColorStop(0, '#12602f'); g.addColorStop(1, '#3fc47b');
    c.fillStyle = g; c.strokeStyle = '#0b3d1e'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(s * 0.5, -s * 0.2, s * 0.35, -s * 0.8, 0, -s);
    c.bezierCurveTo(-s * 0.35, -s * 0.8, -s * 0.5, -s * 0.2, 0, 0);
    c.fill(); c.stroke();
    c.restore();
  }
  for (const [bx, by] of [[-s * 0.13, s * 0.05], [s * 0.13, s * 0.05], [0, s * 0.2]]) {
    const g = c.createRadialGradient(bx - 4, by - 4, 2, bx, by, s * 0.17);
    g.addColorStop(0, '#ff8d9a'); g.addColorStop(1, '#b30e2a');
    c.fillStyle = g; c.beginPath(); c.arc(bx, by, s * 0.15, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

function bulbRope(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, step: number, seed: number) {
  const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(len / step));
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  // wire: a gentle sag between bulbs
  c.strokeStyle = '#173d25'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath();
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, sag = Math.sin(t * n * Math.PI) * 7;
    pts.push([x1 + (x2 - x1) * t + nx * sag, y1 + (y2 - y1) * t + ny * sag]);
  }
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.stroke();
  const r = rng(seed);
  pts.forEach(([px, py], i) => {
    if (i === 0 || i === n) return;
    const col = BULBS[(i + Math.floor(r() * 2)) % BULBS.length];
    const g = c.createRadialGradient(px, py, 1, px, py, 26);
    g.addColorStop(0, col + 'cc'); g.addColorStop(1, col + '00');
    c.fillStyle = g; c.beginPath(); c.arc(px, py, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = col; c.beginPath(); c.ellipse(px, py, 9, 12, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(px - 3, py - 4, 3, 0, Math.PI * 2); c.fill();
  });
}

function bow(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save(); c.translate(x, y);
  c.fillStyle = '#9d0f27'; c.strokeStyle = '#5e0716'; c.lineWidth = 3;
  for (const dir of [-1, 1]) {
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(dir * s * 0.9, -s * 0.9, dir * s * 1.4, s * 0.2, 0, 0); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(dir * s * 0.35, s * 0.4, dir * s * 0.75, s * 1.15, dir * s * 0.55, s * 1.4);
    c.lineTo(dir * s * 0.2, s * 1.15); c.lineTo(0, 0); c.fill(); c.stroke();
  }
  const g = c.createRadialGradient(-4, -4, 2, 0, 0, s * 0.28);
  g.addColorStop(0, '#ff5a6e'); g.addColorStop(1, '#b30e2a');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, s * 0.26, 0, Math.PI * 2); c.fill(); c.stroke();
  c.restore();
}

/** Draws everything that sits behind the photo (the band) and returns the photo window. */
function band(c: CanvasRenderingContext2D, W: number, H: number, style: FrameStyle) {
  const r = rng(7);
  if (style === 'classic') {
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#a30f28'); g.addColorStop(0.5, '#d42340'); g.addColorStop(1, '#a30f28');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.16)';
    for (let i = 0; i < 160; i++) { c.beginPath(); c.arc(r() * W, r() * H, 1 + r() * 2.2, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = GOLD; c.lineWidth = 6; roundRect(c, 14, 14, W - 28, H - 28, 10); c.stroke();
  } else if (style === 'candy') {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.rotate(-Math.PI / 4);
    const span = Math.hypot(W, H);
    c.fillStyle = RED;
    for (let x = -span; x < span; x += 84) c.fillRect(x, -span, 42, span * 2);
    c.restore();
    c.strokeStyle = GREEN; c.lineWidth = 8; roundRect(c, 10, 10, W - 20, H - 20, 6); c.stroke();
  } else {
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
}

/** Ornaments that sit on top of the photo and the band. */
function ornaments(c: CanvasRenderingContext2D, W: number, H: number, x: number, y: number, w: number, h: number, style: FrameStyle) {
  if (style === 'classic') {
    bulbRope(c, 30, BORDER / 2, W - 30, BORDER / 2, 62, 1);
    bulbRope(c, 30, H - BORDER / 2, W - 30, H - BORDER / 2, 62, 2);
    bulbRope(c, BORDER / 2, 30, BORDER / 2, H - 30, 62, 3);
    bulbRope(c, W - BORDER / 2, 30, W - BORDER / 2, H - 30, 62, 4);
    holly(c, 52, 56, 70, -0.5);
    holly(c, W - 52, 56, 70, 0.5);
    holly(c, 52, H - 52, 70, Math.PI + 0.5);
    holly(c, W - 52, H - 52, 70, Math.PI - 0.5);
  } else if (style === 'candy') {
    c.strokeStyle = GREEN; c.lineWidth = 6; roundRect(c, x - 3, y - 3, w + 6, h + 6, 20); c.stroke();
    c.strokeStyle = GOLD; c.lineWidth = 3; roundRect(c, x - 11, y - 11, w + 22, h + 22, 26); c.stroke();
    bow(c, W / 2, 46, 52);
    holly(c, 46, H - 46, 56, Math.PI + 0.6);
    holly(c, W - 46, H - 46, 56, Math.PI - 0.6);
  } else {
    // a snow drift draped over the top edge of the photo
    c.save(); roundRect(c, x, y, w, h, 18); c.clip();
    c.fillStyle = '#f4f9ff'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14; c.shadowOffsetY = 5;
    c.beginPath(); c.moveTo(x, y);
    const n = 9, seg = w / n;
    for (let i = 0; i < n; i++) {
      const d = 34 + ((i * 37) % 28);
      c.bezierCurveTo(x + seg * i + seg * 0.15, y + d * 1.25, x + seg * (i + 1) - seg * 0.15, y + d * 1.25, x + seg * (i + 1), y + 8);
    }
    c.lineTo(x + w, y - 4); c.lineTo(x, y - 4); c.closePath(); c.fill();
    c.restore();
    star(c, W - 70, 62, 20, GOLD);
    star(c, 70, H - 60, 16, GOLD);
  }
}

function plaque(c: CanvasRenderingContext2D, W: number, H: number, text: string, style: FrameStyle) {
  const bandTop = H - BORDER - CAPTION_H, pad = 40, pw = W - 2 * (BORDER + 6), ph = CAPTION_H - 30, px = BORDER + 6, py = bandTop + (H - BORDER - 8 - bandTop - ph) / 2;
  c.save();
  c.fillStyle = style === 'candy' ? 'rgba(255,255,255,.96)' : style === 'classic' ? 'rgba(80,6,20,.72)' : 'rgba(7,11,30,.62)';
  roundRect(c, px, py, pw, ph, 22); c.fill();
  c.strokeStyle = GOLD; c.lineWidth = 3; roundRect(c, px, py, pw, ph, 22); c.stroke();
  let size = 64;
  const fam = 'Outfit, "Segoe UI", Arial, sans-serif';
  c.font = `800 ${size}px ${fam}`;
  while (c.measureText(text).width > pw - pad * 2 && size > 22) { size -= 2; c.font = `800 ${size}px ${fam}`; }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = style === 'candy' ? RED : '#fff3cf';
  c.fillText(text, W / 2, py + ph / 2 + 3);
  c.restore();
}


/* ---------- Santa girl: the photo's face shows through the character's blank face ---------- */
const santaImg = new Image();
/** Resolves once the character artwork is decoded (frames can be drawn before this, minus the character). */
export const assetsReady: Promise<void> = new Promise(res => { santaImg.onload = () => res(); santaImg.onerror = () => res(); santaImg.src = santaGirlUrl; });
/** The face hole in the 1080x1350 artwork (slightly oversized so the photo tucks under the hair and collar). */
const SANTA_WIN = { x: 335, y: 326, w: 376, h: 336 };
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
function santaRegion(src: { width: number; height: number }, o: Pick<FrameOptions, 'face' | 'zoom' | 'panX' | 'panY'>) {
  const ar = SANTA_WIN.w / SANTA_WIN.h;
  let rw: number, rh: number, cx: number, cy: number;
  if (o.face) {
    rw = Math.max(o.face.w / 0.7, (o.face.h * ar) / 0.84); rh = rw / ar;
    cx = o.face.x + o.face.w / 2; cy = o.face.y + o.face.h / 2 - rh * 0.03;
  } else {
    const k = Math.max(SANTA_WIN.w / src.width, SANTA_WIN.h / src.height);
    rw = SANTA_WIN.w / k; rh = SANTA_WIN.h / k; cx = src.width / 2; cy = src.height / 2;
  }
  const z = clamp(o.zoom, 1, 3); rw /= z; rh /= z;
  const fit = Math.min(1, src.width / rw, src.height / rh); rw *= fit; rh *= fit;
  cx += (clamp(o.panX, 0, 1) - 0.5) * rw; cy += (clamp(o.panY, 0, 1) - 0.5) * rh;
  return { sx: clamp(cx - rw / 2, 0, src.width - rw), sy: clamp(cy - rh / 2, 0, src.height - rh), sw: rw, sh: rh };
}

function renderSanta(c: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number }, o: FrameOptions) {
  band(c, W, H, 'snowy');
  // a snowy drift for her to stand on
  c.save(); c.fillStyle = '#f4f9ff'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 24; c.shadowOffsetY = -6;
  c.beginPath(); c.ellipse(W / 2, H - 6, W * 0.46, 78, 0, 0, Math.PI * 2); c.fill(); c.restore();
  // just the face, behind the artwork
  const r = santaRegion(src, o), { x, y, w, h } = SANTA_WIN;
  // her skin tone underneath, then the photo faded out toward its edge so it melts into her head
  c.fillStyle = skinTone(src, o.face); c.fillRect(x, y, w, h);
  const f = document.createElement('canvas'); f.width = w; f.height = h;
  const fc = f.getContext('2d')!;
  fc.imageSmoothingQuality = 'high';
  fc.drawImage(src, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
  fc.globalCompositeOperation = 'destination-in';
  fc.translate(w / 2, h / 2); fc.scale(1, h / w);
  const g = fc.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  g.addColorStop(0, '#000'); g.addColorStop(0.66, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  fc.fillStyle = g; fc.fillRect(-w / 2, -w / 2, w, w);
  c.drawImage(f, x, y);
  if (santaImg.complete && santaImg.naturalWidth) c.drawImage(santaImg, 0, 0, W, H);
}

/** Size of the photo as drawn, and how far it overflows its window (the room available for dragging), in output pixels. */
export function photoFit(src: { width: number; height: number }, o: Pick<FrameOptions, 'zoom' | 'caption' | 'style'>) {
  // Santa girl: dragging moves the face window's view by one window width across the whole range
  if (o.style === 'santa') return { dw: SANTA_WIN.w, dh: SANTA_WIN.h, overX: SANTA_WIN.w, overY: SANTA_WIN.h };
  const H = OUT_H;
  const w = OUT_W - 2 * BORDER, h = H - 2 * BORDER - (o.caption.trim() ? CAPTION_H : 0);
  const k = Math.max(w / src.width, h / src.height) * Math.min(3, Math.max(1, o.zoom));
  const dw = src.width * k, dh = src.height * k;
  return { dw, dh, overX: Math.max(0, dw - w), overY: Math.max(0, dh - h) };
}

/** Renders a framed photo onto a fresh canvas. `src` is any decoded image. */
export function renderFramed(src: CanvasImageSource & { width: number; height: number }, o: FrameOptions): HTMLCanvasElement {
  const W = OUT_W, H = OUT_H;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  if (o.style === 'santa') { renderSanta(c, W, H, src, o); return cv; }
  const cap = o.caption.trim();
  const x = BORDER, y = BORDER, w = W - 2 * BORDER, h = H - 2 * BORDER - (cap ? CAPTION_H : 0);

  band(c, W, H, o.style);

  // photo: cover-crop to the window, then zoom around the centre
  c.save(); roundRect(c, x, y, w, h, 18); c.clip();
  const m = photoFit(src, o);
  const px = Math.min(1, Math.max(0, o.panX)), py = Math.min(1, Math.max(0, o.panY));
  c.imageSmoothingQuality = 'high';
  c.drawImage(src, x - m.overX * px, y - m.overY * py, m.dw, m.dh);
  c.restore();

  ornaments(c, W, H, x, y, w, h, o.style);
  if (cap) plaque(c, W, H, cap, o.style);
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
