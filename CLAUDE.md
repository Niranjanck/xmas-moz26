# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install
npm run dev        # Vite dev server, http://localhost:5173
npm run build       # tsc -b && vite build -> dist/
npm run typecheck   # tsc -b only
npm run preview     # serve the built dist/
```

No test suite, no lint config. `typecheck` is the only automated check — run it after changes.

## What this is

Single-page React 18 + TypeScript + three.js app for an office Christmas party, built with Vite. Three full-screen "pages" selected by `location.hash` (`App.tsx`): `countdown`, `race`, `admin`. No router. Keyboard shortcuts switch pages on display screens (1/2/3, F for fullscreen) — see `App.tsx`'s `onKey` handler.

Intended usage is two browser windows on the same computer: one showing Countdown or Race on a projector, one as the Control room (`admin`) for entering scores. See README.md for party-operator instructions and the vehicle/ranking rules — don't duplicate that content here.

## State and cross-window sync

`store.ts` is the entire data layer: one `State` object (title, event datetime, teams, tasks, scores) held in a module-level variable, persisted to `localStorage`, and broadcast to other same-origin tabs/windows via `BroadcastChannel` (with a `storage` event fallback). Components read it through `useStore()` (`useSyncExternalStore`). All writes go through `update((draft) => { ... })`, which mutates a `structuredClone`, persists, and notifies every listener — there is no other way to change state. `seed.json` is the default/reset data; `resetToSeed()` restores it.

Because sync works via localStorage + BroadcastChannel, it's single-origin, same-browser only — it does not sync across different computers or browsers.

## Scoring and ranking (`ranking.ts`)

`total()` sums a team's scores across all tasks. `ranked()` sorts teams by total. `ranks()` gives tied teams the same rank number. `kinds()` maps rank position to a vehicle (F1 car / motorbike / bicycle / runner / snail / sleeping koala) per the rules documented in README.md — the logic here is the source of truth if the two ever disagree.

## three.js scene code

- `three/world.ts` — the 3D town for the Countdown screen (houses, tree, logo, kids, Santa, sky, cloud countdown).
- `three/models.ts` — race vehicles, Santa's F1 car, koala.
- `three/cityEngine.ts` — renderer/post-processing for the town.
- `three/laneEngine.ts` — draws each team's vehicle into its lane for the Race screen.

`world.ts` and `models.ts` are carried over from an earlier version and carry `// @ts-nocheck` — they're deliberately excluded from strict type checking. Don't try to "fix" that without reason; new procedural-scene code added there can follow the existing loose style.

`icons.ts` provides SVG icon fallbacks for the case where three.js/WebGL isn't available.

## External integration (`gameLeader.ts`)

Fetches the public leaderboard from a separate "Secret Santa sleigh-ride" game, surfaced on the towed banner when the sleigh is clicked on the Countdown screen. Calls a same-origin path `/sso-game`, which `vite.config.ts` proxies to `https://api.secretsantaorganizer.com` (dev and preview only — see the `ssoProxy` config). This is a different scoring system from the one in `store.ts`; don't conflate the two leaderboards.

`fetchSleighWinners()` returns both a `fake` winner (the board's literal #1) and a `real` winner (the first entry not on the `VITE_MALPRACTICED_NAMES` env list — see README.md for the operator-facing explanation). `three/world.ts`'s banner-reveal phase machine (`sleighReveal`/`paintBanner`/`redraw` in the banner block) shows `fake` first, then — only once the sleigh has fully parked (`rideMode==='hover'`) — plays a stamp/splat sequence into `real` if the two differ. The phase timer is deliberately gated on `rideMode==='hover'`: starting it immediately on click was a real bug (the whole reveal could finish while the banner was still closed mid-flight, invisible to viewers).

`sfx.ts` synthesizes the stamp-thud and snowball-splat sounds via WebAudio — no audio asset files in this project.

## Build quirk

`vite.config.ts` sets `base: './'` so the built `dist/` can be opened from any sub-path or directly off a USB stick, not just domain root. Keep this if touching build config — it's required for the "upload dist anywhere" deployment story in the README.
