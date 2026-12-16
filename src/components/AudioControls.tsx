import { audio, useAudioState } from '../audio';

/**
 * Sound icon, styled and positioned like the Team score / Home pill, mirrored to the opposite corner.
 * Shows off (🔇) until the first click, because that's the truth — nothing plays before then, and
 * looking "on" pre-click reads as a lie. First click unlocks audio (browsers require a real gesture);
 * once unlocked, it's a plain mute toggle reflecting the real (persisted) mute state.
 */
export default function AudioControls() {
  const { muted, started } = useAudioState();
  const onClick = () => { if (!started) audio.start(); else audio.toggleMuted(); };
  const showMuted = !started || muted;
  return (
    <button
      type="button"
      className="pill-link audio-toggle"
      aria-label={!started ? 'Enable sound' : muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={showMuted}
      onClick={onClick}
    >
      <span className="sheen" />
      {showMuted ? '🔇' : '🔊'}
    </button>
  );
}
