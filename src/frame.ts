/**
 * Christmas photo frames, drawn on a canvas in the visitor's browser.
 * Nothing is uploaded: the photo is decoded, framed and exported locally.
 */
import santaGirlUrl from './assets/santa-girl.png';
import momentsOverlayUrl from './assets/happy-moments-overlay.png';

export type FrameStyle = 'santa' | 'moments';

/** A detected face, in source-photo pixels. */
export interface FaceBox { x: number; y: number; w: number; h: number }

export const FRAME_STYLES: { id: FrameStyle; label: string }[] = [
  { id: 'moments', label: 'Happy Moments' },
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

/* ---------- Santa girl: the photo's face shows through the character's blank face ---------- */
const santaImg = new Image();
/* ---------- Happy Moments: the brand overlay (snow, logo, footer) PNG, drawn on top of the photo ---------- */
const momentsImg = new Image();
/** Resolves once the frame artwork is decoded (frames can be drawn before this, minus the artwork). */
export const assetsReady: Promise<void> = Promise.all([loadImg(santaImg, santaGirlUrl), loadImg(momentsImg, momentsOverlayUrl)]).then(() => {});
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
  band(c, W, H);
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
  // Santa girl: dragging moves the face window's view by one window width across the whole range
  if (o.style === 'santa') return { dw: SANTA_WIN.w, dh: SANTA_WIN.h, overX: SANTA_WIN.w, overY: SANTA_WIN.h };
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
  if (o.style === 'santa') { renderSanta(c, W, H, src, o); return cv; }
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
