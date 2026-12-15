/** Tiny synthesized sound effects for the sleigh-banner reveal. No audio files, just WebAudio. */

let ctx: AudioContext | null = null;

function audio(): AudioContext {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number, shape: (i: number, n: number) => number): AudioBuffer {
  const buf = c.createBuffer(1, Math.max(1, Math.round(c.sampleRate * seconds)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i, d.length);
  return buf;
}

/** Rising whoosh as the giant stamp swoops in from the audience side. */
export function playStampWhoosh(): void {
  try {
    const c = audio(), t = c.currentTime, dur = 0.5;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, dur, (i, n) => Math.pow(i / n, 1.4));
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.setValueAtTime(0.7, t);
    filt.frequency.setValueAtTime(300, t);
    filt.frequency.exponentialRampToValueAtTime(2600, t + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(gain).connect(c.destination);
    src.start(t);
  } catch { /* audio unavailable (autoplay policy, no WebAudio, etc.) */ }
}

/** Heavy rubber-stamp slam: a low thump plus a short transient knock. */
export function playStampThud(): void {
  try {
    const c = audio(), t = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.9, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(gain).connect(c.destination);
    osc.start(t); osc.stop(t + 0.28);

    const knock = c.createBufferSource();
    knock.buffer = noiseBuffer(c, 0.06, (i, n) => Math.pow(1 - i / n, 3));
    const knockGain = c.createGain();
    knockGain.gain.setValueAtTime(0.5, t);
    knock.connect(knockGain).connect(c.destination);
    knock.start(t);
  } catch { /* audio unavailable */ }
}

/** Heavy cannonball boom with a crackle of shattering coal. */
export function playCannonBoom(): void {
  try {
    const c = audio(), t = c.currentTime, dur = 0.5;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.3);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(1, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t); osc.stop(t + dur);

    const boom = c.createBufferSource();
    boom.buffer = noiseBuffer(c, dur, (i, n) => Math.pow(1 - i / n, 1.6));
    const boomFilt = c.createBiquadFilter();
    boomFilt.type = 'lowpass';
    boomFilt.frequency.setValueAtTime(1200, t);
    boomFilt.frequency.exponentialRampToValueAtTime(200, t + dur);
    const boomGain = c.createGain();
    boomGain.gain.setValueAtTime(0.8, t);
    boom.connect(boomFilt).connect(boomGain).connect(c.destination);
    boom.start(t);

    for (let i = 0; i < 7; i++) {
      const at = t + 0.03 + Math.random() * 0.3;
      const crackle = c.createBufferSource();
      crackle.buffer = noiseBuffer(c, 0.025, (j, n) => Math.pow(1 - j / n, 4));
      const cFilt = c.createBiquadFilter();
      cFilt.type = 'highpass';
      cFilt.frequency.setValueAtTime(1800 + Math.random() * 1500, at);
      const cGain = c.createGain();
      cGain.gain.setValueAtTime(0.35, at);
      crackle.connect(cFilt).connect(cGain).connect(c.destination);
      crackle.start(at);
    }
  } catch { /* audio unavailable */ }
}
