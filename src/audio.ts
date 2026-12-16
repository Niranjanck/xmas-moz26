/**
 * Global audio manager: one shared AudioContext for music (crossfaded), a quiet ambience layer,
 * and one-shot sound effects. Lives outside the page components so music survives hash navigation.
 * Mounted once by App.tsx; pages call playMusic()/playSfx() from effects, never create sources per frame.
 */
import { useSyncExternalStore } from 'react';

export type MusicId = 'countdown' | 'race';
export type SfxId =
  | 'sleigh-bells' | 'sleigh-travel' | 'sleigh-brake' | 'tree-twinkle' | 'tick' | 'final-bell'
  | 'points' | 'overtake' | 'new-leader' | 'nav';

// Real licensed recordings (see public/audio/CREDITS.md). If one of these is ever removed —
// to swap in your own replacement, or just missing — load() below falls back to the synthesized
// placeholder .wav of the same name in public/audio/placeholders/ (scripts/gen-placeholder-audio.mjs).
const FILES: Record<string, string> = {
  'music-countdown': '/audio/music-countdown.mp3',
  'music-race': '/audio/music-race.mp3',
  'ambience-wind': '/audio/ambience-wind.mp3',
  'sfx-sleigh-bells': '/audio/sfx-sleigh-bells.mp3',
  'sfx-sleigh-travel': '/audio/sfx-sleigh-travel.mp3',
  'sfx-sleigh-brake': '/audio/sfx-sleigh-brake.mp3',
  'sfx-tree-twinkle': '/audio/sfx-tree-twinkle.mp3',
  'sfx-tick': '/audio/sfx-tick.mp3',
  'sfx-final-bell': '/audio/sfx-final-bell.mp3',
  'sfx-points': '/audio/sfx-points.mp3',
  'sfx-overtake': '/audio/sfx-overtake.mp3',
  'sfx-new-leader': '/audio/sfx-new-leader.mp3',
  'sfx-nav': '/audio/sfx-nav.mp3',
};
const FALLBACK_FILES: Record<string, string> = Object.fromEntries(
  Object.keys(FILES).map((key) => [key, `/audio/placeholders/${key}.wav`]),
);
const MUSIC_FILE: Record<MusicId, string> = { countdown: 'music-countdown', race: 'music-race' };
const SFX_FILE: Record<SfxId, string> = {
  'sleigh-bells': 'sfx-sleigh-bells', 'sleigh-travel': 'sfx-sleigh-travel', 'sleigh-brake': 'sfx-sleigh-brake',
  'tree-twinkle': 'sfx-tree-twinkle', tick: 'sfx-tick',
  'final-bell': 'sfx-final-bell', points: 'sfx-points', overtake: 'sfx-overtake',
  'new-leader': 'sfx-new-leader', nav: 'sfx-nav',
};

const STORE_KEY = 'xmas-audio-v1';
type Settings = { muted: boolean; musicVolume: number; sfxVolume: number };
const DEFAULTS: Settings = { muted: false, musicVolume: 0.28, sfxVolume: 0.6 };

// A light convolution reverb on the effects bus, so they feel like they're sitting in the snowy
// scene rather than pasted flat on top of it. One config value each — flip REVERB_ENABLED off, or
// turn REVERB_MIX down, if it ever feels like too much.
const REVERB_ENABLED = true;
const REVERB_MIX = 0.16;

/** A short, soft-decaying noise burst shaped into an impulse response — a small synthesized "room", not a sample. */
function makeReverbImpulse(ctx: AudioContext, duration = 1.4, decay = 2.6): AudioBuffer {
  const length = Math.round(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return buf;
}

function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}

export type AudioSnapshot = { started: boolean; muted: boolean; musicVolume: number; sfxVolume: number };

const FADE = 1; // seconds, crossfade / ambience fade time

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGainA!: GainNode;
  private musicGainB!: GainNode;
  private ambienceGain!: GainNode;
  private sfxGain!: GainNode;
  private reverbGain?: GainNode;
  private musicSrc: { a?: AudioBufferSourceNode; b?: AudioBufferSourceNode; active: 'a' | 'b' } = { active: 'a' };
  private ambienceSrc?: AudioBufferSourceNode;
  private currentMusic: MusicId | null = null;
  private duckedForHiddenTab = false;
  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private lastSfxAt = new Map<string, number>();
  private pendingMusic: MusicId | null = null;
  private settings: Settings = loadSettings();
  private listeners = new Set<() => void>();
  private snapshot: AudioSnapshot;

  constructor() {
    this.snapshot = { started: false, ...this.settings };
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = () => this.snapshot;
  private emit(started: boolean) {
    this.snapshot = { started, muted: this.settings.muted, musicVolume: this.settings.musicVolume, sfxVolume: this.settings.sfxVolume };
    this.listeners.forEach((l) => l());
  }

  private ensureCtx(): AudioContext {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.musicGainA = ctx.createGain();
    this.musicGainB = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.musicGainA.gain.value = 0;
    this.musicGainB.gain.value = 0;
    this.ambienceGain.gain.value = 0;
    this.musicGainA.connect(this.master);
    this.musicGainB.connect(this.master);
    this.ambienceGain.connect(this.master);
    this.sfxGain.connect(this.master);
    if (REVERB_ENABLED) {
      const convolver = ctx.createConvolver();
      convolver.buffer = makeReverbImpulse(ctx);
      this.reverbGain = ctx.createGain();
      this.reverbGain.gain.value = REVERB_MIX;
      this.sfxGain.connect(convolver).connect(this.reverbGain).connect(this.master);
    }
    this.master.connect(ctx.destination);
    this.master.gain.value = this.settings.muted ? 0 : 1;
    this.sfxGain.gain.value = this.settings.sfxVolume;
    document.addEventListener('visibilitychange', this.onVisibility);
    return ctx;
  }

  private onVisibility = () => {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (document.hidden) {
      this.duckedForHiddenTab = true;
      this.master.gain.linearRampToValueAtTime(0, t + 0.3);
    } else if (this.duckedForHiddenTab) {
      this.duckedForHiddenTab = false;
      this.master.gain.linearRampToValueAtTime(this.settings.muted ? 0 : 1, t + 0.3);
    }
  };

  get started() { return this.snapshot.started; }

  /**
   * Must be called from a real user gesture. Before this, the manager touches nothing: no AudioContext,
   * no decoding, no scheduled sources — playMusic()/getBuffer() just remember what *should* play and
   * return early. That way there is nothing pre-gesture for a strict browser (Safari especially) to ever
   * refuse; the very first audio work happens inside this click.
   */
  async start() {
    if (this.snapshot.started) return;
    const ctx = this.ensureCtx();
    // The click that starts audio always means "play, unmuted" — never let a stale muted:true
    // from a previous session make the first real gesture a silent no-op.
    if (this.settings.muted) { this.settings.muted = false; this.persist(); }
    this.master.gain.value = 1;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    Object.keys(FILES).forEach((key) => { this.load(key); });
    this.emit(true);
    if (this.pendingMusic) { const id = this.pendingMusic; this.pendingMusic = null; this.playMusic(id); }
  }

  setMuted(muted: boolean) {
    this.settings.muted = muted;
    this.persist();
    if (this.ctx && !this.duckedForHiddenTab) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setValueAtTime(this.master.gain.value, this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 1, this.ctx.currentTime + 0.15);
    }
    this.emit(this.snapshot.started);
  }
  toggleMuted() { this.setMuted(!this.settings.muted); }

  setVolume(kind: 'music' | 'sfx', value: number) {
    const v = Math.max(0, Math.min(1, value));
    if (kind === 'sfx') {
      this.settings.sfxVolume = v;
      if (this.ctx) this.sfxGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    } else {
      this.settings.musicVolume = v;
      if (this.ctx) {
        const activeGain = this.musicSrc.active === 'a' ? this.musicGainA : this.musicGainB;
        activeGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
        this.ambienceGain.gain.setTargetAtTime(this.ambienceSrc ? v * 0.5 : 0, this.ctx.currentTime, 0.1);
      }
    }
    this.persist();
    this.emit(this.snapshot.started);
  }

  private persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.settings)); } catch { /* storage unavailable */ }
  }

  private async fetchAndDecode(ctx: AudioContext, url: string): Promise<AudioBuffer> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.arrayBuffer();
    return ctx.decodeAudioData(data);
  }

  private async load(key: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(key)) return this.buffers.get(key)!;
    const existing = this.loading.get(key);
    if (existing) return existing;
    const url = FILES[key];
    const promise = (async () => {
      const ctx = this.ensureCtx();
      try {
        const buf = await this.fetchAndDecode(ctx, url);
        this.buffers.set(key, buf);
        return buf;
      } catch (err) {
        console.warn(`[audio] missing or unplayable file, falling back to placeholder: ${url}`, err);
        try {
          const buf = await this.fetchAndDecode(ctx, FALLBACK_FILES[key]);
          this.buffers.set(key, buf);
          return buf;
        } catch (fallbackErr) {
          console.warn(`[audio] placeholder also missing or unplayable, skipping: ${FALLBACK_FILES[key]}`, fallbackErr);
          this.buffers.set(key, null);
          return null;
        }
      }
    })();
    this.loading.set(key, promise);
    return promise;
  }

  /** Decoded buffer for reuse elsewhere (e.g. three.js PositionalAudio for the sleigh bells). Null until started. */
  async getBuffer(id: SfxId): Promise<AudioBuffer | null> {
    if (!this.snapshot.started) return null;
    return this.load(SFX_FILE[id]);
  }

  /**
   * Crossfades to a music track over ~1s. Pass null to fade out to silence (e.g. entering the Control room).
   * Before start(), just records the intent (so the right track begins the moment sound is enabled).
   */
  async playMusic(id: MusicId | null) {
    if (!this.snapshot.started) { this.pendingMusic = id; return; }
    if (this.currentMusic === id) return;
    this.currentMusic = id;
    const ctx = this.ensureCtx();
    const outGain = this.musicSrc.active === 'a' ? this.musicGainA : this.musicGainB;
    const outSrc = this.musicSrc.active === 'a' ? this.musicSrc.a : this.musicSrc.b;
    outGain.gain.cancelScheduledValues(ctx.currentTime);
    outGain.gain.setValueAtTime(outGain.gain.value, ctx.currentTime);
    outGain.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE);
    if (outSrc) { const s = outSrc; setTimeout(() => { try { s.stop(); } catch { /* already stopped */ } }, FADE * 1000 + 60); }

    if (!id) { this.stopAmbience(); return; }
    const buf = await this.load(MUSIC_FILE[id]);
    if (!buf || this.currentMusic !== id) return; // missing file, or a newer playMusic() call took over

    const nextActive = this.musicSrc.active === 'a' ? 'b' : 'a';
    const nextGain = nextActive === 'a' ? this.musicGainA : this.musicGainB;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.connect(nextGain);
    nextGain.gain.cancelScheduledValues(ctx.currentTime);
    nextGain.gain.setValueAtTime(0, ctx.currentTime);
    nextGain.gain.linearRampToValueAtTime(this.settings.musicVolume, ctx.currentTime + FADE);
    src.start();
    if (nextActive === 'a') this.musicSrc.a = src; else this.musicSrc.b = src;
    this.musicSrc.active = nextActive;

    if (id === 'countdown') this.playAmbience('ambience-wind'); else this.stopAmbience();
  }

  private async playAmbience(key: string) {
    const ctx = this.ensureCtx();
    const buf = await this.load(key);
    this.stopAmbience();
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.connect(this.ambienceGain);
    this.ambienceGain.gain.cancelScheduledValues(ctx.currentTime);
    this.ambienceGain.gain.setValueAtTime(0, ctx.currentTime);
    this.ambienceGain.gain.linearRampToValueAtTime(this.settings.musicVolume * 0.5, ctx.currentTime + FADE);
    src.start();
    this.ambienceSrc = src;
  }
  private stopAmbience() {
    if (!this.ctx || !this.ambienceSrc) return;
    const s = this.ambienceSrc;
    this.ambienceSrc = undefined;
    this.ambienceGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + FADE);
    setTimeout(() => { try { s.stop(); } catch { /* already stopped */ } }, FADE * 1000 + 60);
  }

  /**
   * One-shot effect. Debounced per id (default 500ms) so rapid changes don't produce a wall of sound.
   * `vary` nudges playback rate ±5% and volume ±10% per play — for sounds that repeat often (points,
   * ticks, overtakes, tree-twinkle), so they don't sound like the exact same recording looping.
   */
  async playSfx(id: SfxId, opts: { volume?: number; minIntervalMs?: number; vary?: boolean } = {}) {
    if (!this.snapshot.started) return;
    const minGap = opts.minIntervalMs ?? 500;
    const now = performance.now();
    const last = this.lastSfxAt.get(id) ?? -Infinity;
    if (now - last < minGap) return;
    this.lastSfxAt.set(id, now);
    const ctx = this.ensureCtx();
    const buf = await this.load(SFX_FILE[id]);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (opts.vary) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.05;
    const gain = ctx.createGain();
    const baseVolume = opts.volume ?? 1;
    gain.gain.value = opts.vary ? baseVolume * (1 + (Math.random() * 2 - 1) * 0.1) : baseVolume;
    src.connect(gain).connect(this.sfxGain);
    src.start();
  }

  /** Last 10 seconds of the countdown: a gentle lift in music volume, easing back once it's over. */
  setCountdownSwell(active: boolean) {
    if (!this.ctx) return;
    const activeGain = this.musicSrc.active === 'a' ? this.musicGainA : this.musicGainB;
    const target = this.settings.musicVolume * (active ? 1.3 : 1);
    activeGain.gain.cancelScheduledValues(this.ctx.currentTime);
    activeGain.gain.setValueAtTime(activeGain.gain.value, this.ctx.currentTime);
    activeGain.gain.linearRampToValueAtTime(target, this.ctx.currentTime + 1);
  }

  /** Countdown hits zero: duck the music briefly so sfx-final-bell has room, then bring it back up. */
  duckForFinalBell(duckMs = 300, holdMs = 1200, restoreMs = 1500) {
    if (!this.ctx) return;
    const activeGain = this.musicSrc.active === 'a' ? this.musicGainA : this.musicGainB;
    const t = this.ctx.currentTime;
    const base = this.settings.musicVolume;
    activeGain.gain.cancelScheduledValues(t);
    activeGain.gain.setValueAtTime(activeGain.gain.value, t);
    activeGain.gain.linearRampToValueAtTime(base * 0.25, t + duckMs / 1000);
    activeGain.gain.setValueAtTime(base * 0.25, t + (duckMs + holdMs) / 1000);
    activeGain.gain.linearRampToValueAtTime(base, t + (duckMs + holdMs + restoreMs) / 1000);
  }
}

export const audio = new AudioManager();

export function useAudioState(): AudioSnapshot {
  return useSyncExternalStore(audio.subscribe, audio.getSnapshot);
}
