# Christmas celebration

A React app for the office Christmas party:

- **Countdown**: a 3D Christmas Eve town with a cloud countdown in the sky, Santa's sleigh, kids playing in the snow and the company logo on the tree.
- **Race**: the "Christmas Grand Prix" leaderboard. Each team's vehicle moves along its lane in proportion to its score, with a score table per task below.
- **Teams**: every team with its members.
- **Control room**: add or delete teams and tasks, enter scores, and set the event title, date and time.
- **Members** (sign-in needed): add or remove people in each team, and draw names at random with "Take a lott".

Built with React 18, TypeScript, Vite and three.js.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

## Using it at the party

Open the app in two windows, on the same computer or on different ones:

1. Put one window on the projector or TV, showing the **Countdown** or **Race** screen. Press **F** for full screen.
2. Keep another window for the **Control room**.

Score changes show up on the other window immediately. Everything is saved in a Firebase database, so every device shows the same scores.

- The Control room asks for the email and password of the Firebase user. Anyone with the link can view the other screens.
- If the internet drops, screens keep showing the last scores. Keep the Control room tab open: changes made offline are sent when the connection returns, but are lost if the tab is closed first.

### Firebase setup

The project is `xmas-moz26` on the free Spark plan. Its web config is in `.env` (not secret). `database.rules.json` is the copy of the security rules; after changing it, paste it into **Realtime Database → Rules** in the Firebase console and publish. To let a different user edit scores, replace the UID in those rules.

On an empty database, the first Control room sign-in uploads that browser's existing data.

The display screens have links in the top-right corner. You can also switch with the keyboard:

| Key | Screen |
| --- | --- |
| 1 | Countdown |
| 2 | Race |
| 3 | Control room |
| 4 | Teams |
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

The 🔊 icon in the corner doubles as the "enable sound" control — the first click unlocks audio (browsers block it before a real click) and starts background music, which then crossfades between the Countdown and Race screens; later clicks just mute/unmute. Mute and volume persist in the browser's `localStorage`. A music volume slider is in the Control room's Event card. Repeated effects (points, ticks, overtakes, sleigh bells, tree twinkle) get a small random nudge in pitch/volume each time so they don't sound identical on every repeat, and effects run through a light convolution reverb to sit in the scene (see `REVERB_ENABLED`/`REVERB_MIX` in `src/audio.ts`).

`public/audio/` holds real, freely-licensed recordings — see `public/audio/CREDITS.md` for the full table (title, author, source, licence, and the exact credit line for anything that needs one; a "Sound credits" link to that file is in the Control room's bottom bar). If a file there is ever deleted, `src/audio.ts` automatically falls back to the synthesized placeholder of the same name in `public/audio/placeholders/` (simple tones/noise from `scripts/gen-placeholder-audio.mjs` — run `node scripts/gen-placeholder-audio.mjs` to regenerate them; no licence owed on those, they're not meant to be final). To replace a real file with your own, keep the same base filename (update the extension in `src/audio.ts`'s `FILES` map if it changes):

| File | Used for |
| --- | --- |
| `music-countdown.mp3` | Countdown screen music, loops |
| `music-race.mp3` | Race screen music, loops |
| `ambience-wind.mp3` | Quiet layer under the Countdown music |
| `sfx-sleigh-bells.mp3` | Positional audio on Santa's sleigh, loops while it flies across the background |
| `sfx-sleigh-travel.mp3` | Positional audio on the sleigh, loops from the click through the swoop in, and again on the swoop back out — distance alone (via THREE's panner) makes it quiet far away and loud up close |
| `sfx-sleigh-brake.mp3` | Plays once as the sleigh snaps into its parked spot, replacing the travel loop |
| `sfx-tree-twinkle.mp3` | Random ambient twinkle, every 20–40s, paired with a brief light flash on the tree |
| `sfx-tick.mp3` | Countdown's last 10 seconds (music also swells slightly during this window) |
| `sfx-final-bell.mp3` | Countdown reaching zero (music briefly ducks to make room, then eases back) |
| `sfx-points.mp3` | A team's score changes (also a quiet confirmation in the Control room) |
| `sfx-overtake.mp3` | A team overtakes another on the Race screen |
| `sfx-new-leader.mp3` | The #1 team changes |
| `sfx-nav.mp3` | Switching screens |

Real tracks should still be compressed, loop-friendly `.mp3` or `.ogg` where practical — files are fetched and decoded once on start, not reloaded per play.

## Put it online

```bash
npm run build
```

This creates a `dist` folder. Upload it to any static host (Netlify, Vercel, GitHub Pages, an internal web server). All copies share the same Firebase data.

## Project layout

```
src/
  App.tsx              screens, keyboard shortcuts
  store.ts             teams, tasks and scores; saved in Firebase and shared live between devices
  firebase.ts          Firebase connection
  auth.ts              Control room sign-in
  ranking.ts           ranks, vehicle rules, timings
  audio.ts             music, ambience and sound-effect manager (see "Audio" above)
  seed.json            starting data (edit to change the default teams and tasks)
  components/
    Countdown.tsx      countdown screen
    Race.tsx           race screen and score table
    Teams.tsx          teams and their members
    Members.tsx        edit members, lottery draw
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
