// Generates placeholder audio for public/audio/ — synthesized procedurally (warm inharmonic "bell" tones,
// softened/filtered noise, a touch of shimmer-delay), the same technique as src/sfx.ts already uses in the
// browser. No external downloads, no licensing concerns. Replace these with real licensed tracks/effects
// whenever you have them (see the "Audio" section in README.md) — filenames must stay the same, only the
// file contents need to change.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const seconds = (n) => Math.round(n * SR);
const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
const noise = () => Math.random() * 2 - 1;

function writeWav(filePath, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

/** Warm "bell"/chime tone: a few softly inharmonic overtones, each decaying faster the higher it is —
 * how real bells and glockenspiels actually behave. Much gentler than a plain sine beep. */
function bell(f, t, decay = 3.2) {
  const partials = [1, 2.0, 2.76, 4.18];
  const amps = [1, 0.5, 0.28, 0.14];
  let s = 0;
  for (let i = 0; i < partials.length; i++) s += sine(f * partials[i], t) * amps[i] * Math.exp(-t * decay * (1 + i * 0.6));
  return s * 0.55;
}

/** Short comb-delay shimmer: a few soft decaying echoes, for a more spacious/magical feel. */
function addShimmer(buf, delaySec = 0.085, feedback = 0.32, mix = 0.5) {
  const d = seconds(delaySec);
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] + (i >= d ? out[i - d] * feedback : 0);
  const res = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) res[i] = buf[i] * (1 - mix) + out[i] * mix;
  return res;
}

/** Soft 1-pole lowpass then a 1-pole highpass, to turn harsh white noise into a gentler whoosh/rumble. */
function softenNoiseBuf(buf, passes = 1) {
  let out = buf;
  for (let p = 0; p < passes; p++) {
    const lp = new Float32Array(out.length);
    let prev = 0;
    for (let i = 0; i < out.length; i++) { prev = prev * 0.85 + out[i] * 0.15; lp[i] = prev; }
    const hp = new Float32Array(out.length);
    let prevHP = 0, prevIn = 0;
    for (let i = 0; i < lp.length; i++) { const v = 0.9 * (prevHP + lp[i] - prevIn); hp[i] = v; prevHP = v; prevIn = lp[i]; }
    out = hp;
  }
  return out;
}

function genTick() {
  // A soft, low wooden "tock" — not a shrill electronic beep. Gentle enough to hear ten times in a row.
  const n = seconds(0.09);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const e = Math.exp(-t * 55);
    buf[i] = (sine(260, t) * 0.8 + softenNoiseBuf(new Float32Array([noise()]))[0] * 0.1) * e * 0.4;
  }
  return buf;
}

function genNav() {
  // A soft, low whoosh — a breath of air, not a laser-zap sweep.
  const n = seconds(0.3);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = i / n; raw[i] = noise() * Math.sin(Math.PI * u) * 0.5; }
  const whoosh = softenNoiseBuf(raw, 2);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR;
    buf[i] = whoosh[i] * 1.6 + sine(260 + u * 180, t) * Math.sin(Math.PI * u) * 0.12;
  }
  return buf;
}

function genPoints() {
  // A warm little two-note "ding-ding" chime, like a soft bell rather than an arcade blip.
  const n = seconds(0.55);
  const buf = new Float32Array(n);
  const notes = [659.25, 987.77]; // E5, B5 — a gentle fifth
  notes.forEach((f, idx) => {
    const start = idx * 0.13;
    for (let i = 0; i < n; i++) {
      const t = i / SR - start;
      if (t >= 0) buf[i] += bell(f, t, 4.5) * 0.7;
    }
  });
  return addShimmer(buf, 0.06, 0.2, 0.3);
}

function genOvertake() {
  // A soft airy whoosh, gently pitched, not a burst of static.
  const n = seconds(0.55);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = i / n; raw[i] = noise() * Math.sin(Math.PI * u) * 0.6; }
  const soft = softenNoiseBuf(raw, 2);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR;
    buf[i] = soft[i] * 1.3 + sine(200 + u * 260, t) * Math.sin(Math.PI * u) * 0.15;
  }
  return buf;
}

function genNewLeader() {
  // A short, warm fanfare of bell tones climbing upward — triumphant but soft-edged.
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const noteDur = 0.15, n = seconds(notes.length * noteDur + 0.6);
  const buf = new Float32Array(n);
  notes.forEach((f, idx) => {
    const start = seconds(idx * noteDur);
    for (let i = 0; start + i < n; i++) {
      const t = i / SR;
      buf[start + i] += bell(f, t, 2.6) * 0.8;
    }
  });
  return addShimmer(buf, 0.09, 0.3, 0.4);
}

function genFinalBell() {
  // A big, warm resonant chord — a cheer, not a car alarm. Long natural decay with shimmer.
  const notes = [523.25, 659.25, 783.99];
  const n = seconds(3);
  const buf = new Float32Array(n);
  notes.forEach((f) => {
    for (let i = 0; i < n; i++) { const t = i / SR; buf[i] += bell(f, t, 1.1) * 0.6; }
  });
  return addShimmer(buf, 0.12, 0.38, 0.45);
}

function genSleighBells() {
  // A handful of soft, warm bell pings — mid-range, not piercing.
  const n = seconds(1.3);
  const buf = new Float32Array(n);
  [0, 0.18, 0.34, 0.52, 0.7, 0.9].forEach((start) => {
    const s = seconds(start);
    const f = 1200 + Math.random() * 500;
    for (let i = 0; s + i < n; i++) { const t = i / SR; buf[s + i] += bell(f, t, 7) * 0.55; }
  });
  return addShimmer(buf, 0.05, 0.22, 0.3);
}

function genTreeTwinkle() {
  // A gentle, music-box-like upward twinkle — soft mid-high bells, not a shrill high beep.
  const notes = [783.99, 1046.5, 1318.5]; // G5 C6 E6 — an octave lower than the original attempt
  const n = seconds(0.9);
  const buf = new Float32Array(n);
  notes.forEach((f, idx) => {
    const start = seconds(idx * 0.14);
    for (let i = 0; start + i < n; i++) { const t = i / SR; buf[start + i] += bell(f, t, 5) * 0.5; }
  });
  return addShimmer(buf, 0.07, 0.25, 0.35);
}

/**
 * Continuous travel loop: plays from the moment the sleigh is clicked, all the way through the
 * swoop in and, later, the swoop back out. It's attached as THREE.PositionalAudio, so distance
 * attenuation (far = quiet, near = loud) comes for free from the panner — this just needs to be
 * a steady, seamlessly-loopable, airy rush-of-flight texture, not an event with its own shape.
 */
function genSleighTravel() {
  const n = seconds(3);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) raw[i] = noise();
  const soft = softenNoiseBuf(raw, 2);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const flutter = 0.78 + 0.22 * Math.sin(2 * Math.PI * t * 2.1);
    const loopFade = Math.min(1, Math.min(i, n - i) / seconds(0.4));
    buf[i] = soft[i] * 2.4 * flutter * loopFade;
  }
  return addShimmer(buf, 0.09, 0.18, 0.2);
}

/**
 * The sleigh braking hard into its parked spot: plays once, right at arrival (replacing the
 * travel loop). A decelerating, pitch-falling skid, a soft thump as it actually stops, then a
 * few bells jingling loose as everything settles — "stopping like a car braking," sleigh-flavoured.
 */
function genSleighBrake() {
  const n = seconds(1.1);
  const buf = new Float32Array(n);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = i / n; raw[i] = noise() * Math.exp(-u * 3.2); }
  const skid = softenNoiseBuf(raw, 2);
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / SR;
    buf[i] += skid[i] * 1.7 + sine(340 - u * 240, t) * Math.exp(-u * 4) * 0.25;
  }
  for (let i = 0; i < n; i++) { const t = i / SR; buf[i] += sine(90, t) * Math.exp(-t * 11) * 0.5; }
  [0.42, 0.6, 0.82].forEach((start) => {
    const s = seconds(start), f = 1300 + Math.random() * 400;
    for (let i = 0; s + i < n; i++) { const t = i / SR; buf[s + i] += bell(f, t, 8) * 0.3; }
  });
  return addShimmer(buf, 0.05, 0.22, 0.25);
}

function genAmbienceWind() {
  const n = seconds(10);
  const raw = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    prev = prev * 0.995 + noise() * 0.005;
    raw[i] = prev * 6;
  }
  const soft = softenNoiseBuf(raw, 1);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const swell = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 6);
    const loopFade = Math.min(1, Math.min(i, n - i) / seconds(0.5));
    buf[i] = soft[i] * (0.4 + 0.6 * swell) * loopFade;
  }
  return buf;
}

function genMusicCountdown() {
  // A soft, slow pad — unchanged in spirit, just gently re-tuned for warmth.
  const n = seconds(8);
  const buf = new Float32Array(n);
  const chord = [261.63, 329.63, 392.0, 523.25];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const loopFade = Math.min(1, Math.min(i, n - i) / seconds(1));
    let s = 0;
    chord.forEach((f, idx) => { s += sine(f + Math.sin(t * 0.2 + idx) * 0.6, t) * 0.1; });
    s += sine(130.81, t) * 0.07;
    buf[i] = s * loopFade;
  }
  return addShimmer(buf, 0.18, 0.15, 0.2);
}

function genMusicRace() {
  // A light, upbeat little run, now using warm bell tones instead of plain sine plucks.
  const dur = 4, n = seconds(dur);
  const buf = new Float32Array(n);
  const seq = [392, 440, 523.25, 587.33, 523.25, 440];
  const noteDur = dur / seq.length;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const idx = Math.min(seq.length - 1, Math.floor(t / noteDur));
    const lt = t - idx * noteDur;
    const loopFade = Math.min(1, Math.min(i, n - i) / seconds(0.15));
    buf[i] = bell(seq[idx], lt, 4) * 0.55 * loopFade;
  }
  return buf;
}

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio', 'placeholders');
const files = {
  'music-countdown.wav': genMusicCountdown(),
  'music-race.wav': genMusicRace(),
  'ambience-wind.wav': genAmbienceWind(),
  'sfx-sleigh-bells.wav': genSleighBells(),
  'sfx-sleigh-travel.wav': genSleighTravel(),
  'sfx-sleigh-brake.wav': genSleighBrake(),
  'sfx-tree-twinkle.wav': genTreeTwinkle(),
  'sfx-tick.wav': genTick(),
  'sfx-final-bell.wav': genFinalBell(),
  'sfx-points.wav': genPoints(),
  'sfx-overtake.wav': genOvertake(),
  'sfx-new-leader.wav': genNewLeader(),
  'sfx-nav.wav': genNav(),
};
for (const [name, data] of Object.entries(files)) {
  const p = path.join(outDir, name);
  writeWav(p, data);
  console.log('wrote', path.relative(process.cwd(), p));
}
