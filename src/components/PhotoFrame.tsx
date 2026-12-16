import { useCallback, useEffect, useRef, useState } from 'react';
import PillLink from './PillLink';
import { FRAME_STYLES, assetsReady, loadPhoto, photoFit, renderFramed, type FrameOptions } from '../frame';
import { detectFace, warmUpFaceDetector } from '../face';

type Photo = ImageBitmap | HTMLImageElement;

/**
 * "Frame your photo" screen. The picture never leaves the browser: it is decoded,
 * framed on a canvas and offered back as a download, so no server or database is needed.
 */
export default function PhotoFrame() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [name, setName] = useState('christmas-photo');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [opts, setOpts] = useState<FrameOptions>({ style: 'classic', zoom: 1, panX: 0.5, panY: 0.5, face: null, caption: 'Merry Christmas!' });
  const [faceState, setFaceState] = useState<'idle' | 'looking' | 'found' | 'none'>('idle');
  const [art, setArt] = useState(0); // bumps when the Santa artwork has loaded, so the preview redraws
  const canvasHost = useRef<HTMLDivElement>(null);
  const out = useRef<HTMLCanvasElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof navigator.share === 'function';

  const take = useCallback(async (file?: File | null) => {
    if (!file) return;
    setError(''); setBusy(true);
    try {
      const p = await loadPhoto(file);
      setPhoto(prev => { if ('close' in (prev ?? {})) (prev as ImageBitmap).close(); return p; });
      setOpts(o => ({ ...o, panX: 0.5, panY: 0.5, zoom: 1, face: null }));
      setFaceState('looking');
      detectFace(p).then(face => {
        setOpts(o => ({ ...o, face }));
        setFaceState(face ? 'found' : 'none');
      });
      setName((file.name.replace(/\.[^.]+$/, '') || 'photo').slice(0, 40) + '-christmas');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That photo could not be opened.');
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { assetsReady.then(() => setArt(n => n + 1)); }, []);
  useEffect(() => { warmUpFaceDetector(); }, []);

  // re-draw whenever the photo or a setting changes
  useEffect(() => {
    const host = canvasHost.current;
    if (!host || !photo) return;
    const cv = renderFramed(photo, opts);
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Your photo with a Christmas frame');
    host.replaceChildren(cv);
    out.current = cv;
  }, [photo, opts, art]);

  // drag (mouse, touch or pen) or use the arrow keys to move the photo inside its frame
  const drag0 = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [grab, setGrab] = useState(false);
  const room = () => (photo ? photoFit(photo, opts) : { overX: 0, overY: 0 });
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!photo || e.button > 0) return;
    drag0.current = { x: e.clientX, y: e.clientY, px: opts.panX, py: opts.panY };
    e.currentTarget.setPointerCapture(e.pointerId); setGrab(true);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag0.current, cv = out.current;
    if (!d || !cv) return;
    const scale = cv.width / cv.getBoundingClientRect().width, { overX, overY } = room();
    setOpts(o => ({
      ...o,
      panX: overX > 1 ? Math.min(1, Math.max(0, d.px - ((e.clientX - d.x) * scale) / overX)) : o.panX,
      panY: overY > 1 ? Math.min(1, Math.max(0, d.py - ((e.clientY - d.y) * scale) / overY)) : o.panY,
    }));
  };
  const onUp = () => { drag0.current = null; setGrab(false); };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 0.05, mv: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const v = mv[e.key]; if (!v || !photo) return;
    e.preventDefault();
    setOpts(o => ({ ...o, panX: Math.min(1, Math.max(0, o.panX + v[0])), panY: Math.min(1, Math.max(0, o.panY + v[1])) }));
  };
  const moved = opts.panX !== 0.5 || opts.panY !== 0.5;

  const blob = () => new Promise<Blob>((res, rej) => out.current ? out.current.toBlob(b => (b ? res(b) : rej(new Error('Could not create the image.'))), 'image/jpeg', 0.92) : rej(new Error('Nothing to save yet.')));

  const download = async () => {
    try {
      const b = await blob(), url = URL.createObjectURL(b), a = document.createElement('a');
      a.href = url; a.download = `${name}.jpg`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the photo.'); }
  };
  const share = async () => {
    try {
      const f = new File([await blob()], `${name}.jpg`, { type: 'image/jpeg' });
      if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'My Christmas photo' });
      else download();
    } catch (e) { if ((e as Error).name !== 'AbortError') setError('Sharing did not work here. Use Download instead.'); }
  };

  const set = <K extends keyof FrameOptions>(k: K, v: FrameOptions[K]) => setOpts(o => ({ ...o, [k]: v }));

  return (
    <section className="page on frame-page" id="frame">
      <PillLink href="#countdown" label="Home" clearHash />
      <div className="fr-wrap">
        <header className="fr-head">
          <h1>Frame your photo</h1>
          <p>Pick a picture, choose a Christmas frame, and save it. Your photo stays on your device and is never uploaded.</p>
        </header>

        <div className="fr-grid">
          <div className="fr-stage">
            {!photo ? (
              <label
                className={'fr-drop' + (drag ? ' over' : '')}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]); }}
              >
                <input ref={input} type="file" accept="image/*" onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
                <span className="fr-drop-icon" aria-hidden="true">🎄</span>
                <strong>{busy ? 'Opening your photo…' : 'Choose a photo'}</strong>
                <span>or drop one here</span>
              </label>
            ) : (
              <>
                <div
                  className={'fr-preview drag' + (grab ? ' grabbing' : '')}
                  ref={canvasHost}
                  tabIndex={0}
                  role="group"
                  aria-label="Framed photo. Drag, or use the arrow keys, to move the photo inside the frame."
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
                />
                <p className="fr-hint">Drag the photo to reposition it{moved && <> · <button type="button" className="link" onClick={() => setOpts(o => ({ ...o, panX: 0.5, panY: 0.5 }))}>Reset position</button></>}</p>
              </>
            )}
            {error && <p className="fr-error" role="alert">{error}</p>}
            {photo && opts.style === 'santa' && faceState === 'none' && <p className="fr-note">We could not find a face automatically, so the whole photo is shown. Drag and zoom to put the face in the frame.</p>}
          </div>

          <div className="fr-panel">
            <fieldset>
              <legend>Frame</legend>
              <div className="fr-chips">
                {FRAME_STYLES.map(s => (
                  <button key={s.id} type="button" className={'chip' + (opts.style === s.id ? ' on' : '')} aria-pressed={opts.style === s.id} onClick={() => set('style', s.id)}>{s.label}</button>
                ))}
              </div>
            </fieldset>

            <label className="fr-field">
              <span>Zoom</span>
              <input type="range" min={1} max={3} step={0.05} value={opts.zoom} onChange={e => set('zoom', +e.target.value)} disabled={!photo} />
            </label>

            <label className="fr-field">
              <span>Message</span>
              <input type="text" maxLength={40} value={opts.style === 'santa' ? '' : opts.caption} placeholder={opts.style === 'santa' ? 'Not used in this frame' : 'Leave empty for no message'} disabled={opts.style === 'santa'} onChange={e => set('caption', e.target.value)} />
            </label>

            <div className="fr-actions">
              <button type="button" className="btn pri" onClick={download} disabled={!photo}>Download</button>
              {canShare && <button type="button" className="btn" onClick={share} disabled={!photo}>Share</button>}
              {photo && <button type="button" className="btn" onClick={() => input.current ? input.current.click() : (setPhoto(null))}>Change photo</button>}
            </div>
            {photo && <input ref={input} className="fr-hidden" type="file" accept="image/*" onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} aria-label="Choose another photo" tabIndex={-1} />}
          </div>
        </div>
      </div>
    </section>
  );
}
