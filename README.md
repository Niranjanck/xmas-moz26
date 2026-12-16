# Christmas celebration

A three-screen React app for the office Christmas party:

- **Countdown**: a 3D Christmas Eve town with a cloud countdown in the sky, Santa's sleigh, kids playing in the snow and the company logo on the tree.
- **Race**: the "Christmas Grand Prix" leaderboard. Each team's vehicle moves along its lane in proportion to its score, with a score table per task below.
- **Control room**: add or delete teams and tasks, enter scores, and set the event title, date and time.

Built with React 18, TypeScript, Vite and three.js.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

## Using it at the party

Open the app in two windows on the **same computer**:

1. Put one window on the projector or TV, showing the **Countdown** or **Race** screen. Press **F** for full screen.
2. Keep another window for the **Control room**.

Score changes show up on the other window immediately. Everything is saved in the browser, so it's still there after a refresh or restart. Use the same browser on the same computer throughout.

The display screens have no menu. Use the keyboard to switch:

| Key | Screen |
| --- | --- |
| 1 | Countdown |
| 2 | Race |
| 3 | Control room |
| F | Full screen on/off |

The Control room has a menu at the top. **Reset data** at the bottom puts back the starting teams and scores; it asks "Sure?" first.

## Race rules

- Position along the track follows the score. There is no finish line: the highest score is in front.
- Vehicles depend on score, and teams with equal scores share the same vehicle and rank:
  1st **F1 car**, 2nd **motorbike**, 3rd **bicycle**, then **runners**. The lowest score rides the **snail** once there are 4 or more different scores.
- Everyone on 0 points: everyone sits in an **F1 car** at the start line.
- 0 points while other teams have points: a **sleeping koala** with "Zzz". If it is the only team on 0, it sleeps under a blanket in its team colour.

## Sleigh-ride winner banner

On the Countdown screen, clicking the passing sleigh fetches the public leaderboard from the separate "Secret Santa sleigh-ride" game and shows its #1 on a towed banner.

If some entries on that leaderboard are disqualified for malpractice, list their names in a `.env` file at the project root:

```
VITE_MALPRACTICED_NAMES=Jane Doe,John Smith
```

(Names must match the leaderboard exactly; commas separate multiple names. Requires a dev-server restart or rebuild to take effect.)

When set, clicking the sleigh plays a short reveal: the disqualified #1 is shown first and gets stamped "DISQUALIFIED", then a snowball splat wipes it away to reveal the first legitimate (non-listed) name underneath as "ACTUAL WINNER". With the list empty, the sleigh just shows the real #1 directly, no stamp or splat.

## Audio

The 🔊 icon in the corner doubles as the "enable sound" control — the first click unlocks audio (browsers block it before a real click) and starts background music, which then crossfades between the Countdown and Race screens; later clicks just mute/unmute. Mute and volume persist in the browser's `localStorage`. A music volume slider is in the Control room's Event card.

`public/audio/` currently holds **placeholder sounds only** — simple tones and filtered noise synthesized by `scripts/gen-placeholder-audio.mjs` (`node scripts/gen-placeholder-audio.mjs` regenerates them), the same technique `src/sfx.ts` already uses elsewhere in this app. No real music or recorded effects are bundled, and no licence is owed on these placeholders. Replace them with your own licensed tracks/effects whenever you're ready — keep the same base filenames (the extension can change too, e.g. back to `.mp3`/`.ogg`, as long as you also update the paths in `src/audio.ts`'s `FILES` map):

| File | Used for | Licence / source |
| --- | --- | --- |
| `music-countdown.wav` | Countdown screen music, loops | placeholder — synthesized, no licence needed |
| `music-race.wav` | Race screen music, loops | placeholder — synthesized, no licence needed |
| `ambience-wind.wav` | Quiet layer under the Countdown music | placeholder — synthesized, no licence needed |
| `sfx-sleigh-bells.wav` | Positional audio on Santa's sleigh, loops while it flies across the background | placeholder — synthesized, no licence needed |
| `sfx-sleigh-travel.wav` | Positional audio on the sleigh, loops from the click through the swoop in, and again on the swoop back out — distance alone (via THREE's panner) makes it quiet far away and loud up close | placeholder — synthesized, no licence needed |
| `sfx-sleigh-brake.wav` | Plays once as the sleigh snaps into its parked spot, replacing the travel loop | placeholder — synthesized, no licence needed |
| `sfx-tree-twinkle.wav` | Random ambient twinkle, every 20–40s | placeholder — synthesized, no licence needed |
| `sfx-tick.wav` | Countdown's last 10 seconds | placeholder — synthesized, no licence needed |
| `sfx-final-bell.wav` | Countdown reaching zero | placeholder — synthesized, no licence needed |
| `sfx-points.wav` | A team's score changes (also a quiet confirmation in the Control room) | placeholder — synthesized, no licence needed |
| `sfx-overtake.wav` | A team overtakes another on the Race screen | placeholder — synthesized, no licence needed |
| `sfx-new-leader.wav` | The #1 team changes | placeholder — synthesized, no licence needed |
| `sfx-nav.wav` | Switching screens | placeholder — synthesized, no licence needed |

Real tracks should still be compressed, loop-friendly `.mp3` or `.ogg` where practical — files are fetched and decoded once on start, not reloaded per play.

## Put it online

```bash
npm run build
```

This creates a `dist` folder. Upload it to any static host (Netlify, Vercel, GitHub Pages, an internal web server). Each browser keeps its own copy of the scores.

## Project layout

```
src/
  App.tsx              screens, keyboard shortcuts
  store.ts             teams, tasks and scores; saved in the browser and shared between windows
  ranking.ts           ranks, vehicle rules, timings
  audio.ts             music, ambience and sound-effect manager (see "Audio" above)
  seed.json            starting data (edit to change the default teams and tasks)
  components/
    Countdown.tsx      countdown screen
    Race.tsx           race screen and score table
    Admin.tsx          Control room
    Effects.tsx        cursor trail, click bursts, snowfall
    AudioControls.tsx  sound icon: unlocks audio on first click, then mutes/unmutes
  three/
    world.ts           the 3D town: houses, tree, logo, kids, Santa, sky, cloud countdown
    models.ts          race vehicles, Santa's F1 car, koala
    cityEngine.ts      renderer and post-processing for the town
    laneEngine.ts      draws each team's 3D vehicle into its lane
  icons.ts             SVG icons, plus simple drawings used if a computer can't run 3D
  styles.css           all styles
```

`world.ts` and `models.ts` hold the procedural three.js scene code carried over from the first version. They are excluded from strict type checking with `// @ts-nocheck`.
