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

// Placeholder sounds are synthesized .wav (see scripts/gen-placeholder-audio.mjs). Swap in real licensed
// .mp3/.ogg tracks when you have them — just overwrite these paths' extensions too if you do.
const FILES: Record<string, string> = {
  'music-countdown': '/audio/music-countdown.wav',
  'music-race': '/audio/music-race.wav',
  'ambience-wind': '/audio/ambience-wind.wav',
  'sfx-sleigh-bells': '/audio/sfx-sleigh-bells.wav',
  'sfx-sleigh-travel': '/audio/sfx-sleigh-travel.wav',
  'sfx-sleigh-brake': '/audio/sfx-sleigh-brake.wav',
  'sfx-tree-twinkle': '/audio/sfx-tree-twinkle.wav',
  'sfx-tick': '/audio/sfx-tick.wav',
  'sfx-final-bell': '/audio/sfx-final-bell.wav',
  'sfx-points': '/audio/sfx-points.wav',
  'sfx-overtake': '/audio/sfx-overtake.wav',
  'sfx-new-leader': '/audio/sfx-new-leader.wav',
  'sfx-nav': '/audio/sfx-nav.wav',
};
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

  private async load(key: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(key)) return this.buffers.get(key)!;
    const existing = this.loading.get(key);
    if (existing) return existing;
    const url = FILES[key];
    const promise = (async () => {
      try {
        const ctx = this.ensureCtx();
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(data);
        this.buffers.set(key, buf);
        return buf;
      } catch (err) {
        console.warn(`[audio] missing or unplayable file, skipping: ${url}`, err);
        this.buffers.set(key, null);
        return null;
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

  /** One-shot effect. Debounced per id (default 500ms) so rapid changes don't produce a wall of sound. */
  async playSfx(id: SfxId, opts: { volume?: number; minIntervalMs?: number } = {}) {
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
    const gain = ctx.createGain();
    gain.gain.value = opts.volume ?? 1;
    src.connect(gain).connect(this.sfxGain);
    src.start();
  }
}

export const audio = new AudioManager();

export function useAudioState(): AudioSnapshot {
  return useSyncExternalStore(audio.subscribe, audio.getSnapshot);
}
