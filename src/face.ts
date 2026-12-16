import type { FaceDetector as MpFaceDetector } from '@mediapipe/tasks-vision';
import type { FaceBox } from './frame';

type Src = (ImageBitmap | HTMLImageElement) & { width: number; height: number };

/* The detector (about 15 MB of WebAssembly and a 230 KB model) is bundled with the site under /public and loaded
   only when a face is first needed. Nothing is fetched from another website and no photo leaves the device. */
const base = import.meta.env.BASE_URL;
let detector: Promise<MpFaceDetector | null> | null = null;

function load() {
  detector ??= (async () => {
    try {
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const files = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
      return await FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${base}models/blaze_face_short_range.tflite`, delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.5,
      });
    } catch (e) {
      console.warn('Face detector could not start', e);
      return null;
    }
  })();
  return detector;
}

/** Starts loading the detector early so the first photo is not delayed. */
export const warmUpFaceDetector = () => { void load(); };

/** The browser's own detector, where one exists; a fallback if the bundled one cannot run. */
async function nativeDetect(src: Src): Promise<FaceBox | null> {
  const FD = (globalThis as { FaceDetector?: new (o?: { fastMode?: boolean; maxDetectedFaces?: number }) => { detect(i: CanvasImageSource): Promise<{ boundingBox: DOMRectReadOnly }[]> } }).FaceDetector;
  if (!FD) return null;
  try {
    const best = (await new FD({ fastMode: false, maxDetectedFaces: 5 }).detect(src)).map(f => f.boundingBox).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return best && best.width > 8 ? { x: best.x, y: best.y, w: best.width, h: best.height } : null;
  } catch { return null; }
}

/**
 * Finds the biggest face in a photo, on the device. Returns null when there is none, so the caller can
 * fall back to showing the whole photo for the person to position by hand.
 */
export async function detectFace(src: Src): Promise<FaceBox | null> {
  const d = await load();
  if (!d) return nativeDetect(src);
  try {
    const boxes = d.detect(src).detections.map(x => x.boundingBox).filter((b): b is NonNullable<typeof b> => !!b);
    const best = boxes.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return best && best.width > 8 ? { x: best.originX, y: best.originY, w: best.width, h: best.height } : null;
  } catch (e) {
    console.warn('Face detection failed', e);
    return nativeDetect(src);
  }
}
