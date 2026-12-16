# Move party data from localStorage to Firebase

Status: built. Size: small change.

## Intent
Replace localStorage as the source of truth for party data with a hosted database, so every
screen on any device shows the same live scores. (Moving off localStorage was the request; the
multi-device goal is our assumption.)

## Goals
- Countdown, Race and Control room update live across devices and browsers.
- Anyone with the link can view; only the signed-in Control room can write, enforced by the database.
- Simultaneous score entry does not lose points.
- A wifi drop or refresh still shows the last known scores.

## Non-goals
- Individual accounts per scorer, score history or audit log.
- Moving sound settings (they stay per device in localStorage).
- Changes to Countdown/Race visuals or ranking rules.

## Approaches
1. **Firebase Realtime Database (picked).** Live sync, atomic increments and login with no server
   code; free Spark plan. Trade-off: Google-specific, 100 simultaneous connections.
2. Supabase. SQL and live sync, but more setup, and free projects pause when inactive.
3. Upstash Redis via Vercel. Needs API code and polling, so updates are slightly late.

## Design
**Data**, under `/party`: `title`, `event`, `teams/{id}: {name, color, order}`,
`tasks/{id}: {name, order}`, `scores/{teamId}/{taskId}: number`.
Teams and tasks are keyed by id, not stored as arrays, so simultaneous additions do not collide.
`store.ts` converts to and from the existing `State` type; components keep their current shape.
Firebase drops empty objects, so missing teams, tasks or scores are read as empty.

**Store (`store.ts`)**
- `useStore()`, `getState()`, `update()` and `resetToSeed()` keep their signatures.
- `update()` writes only the paths that changed, not the whole state.
- New `addPoints(teamId, taskId, points)` uses Firebase's atomic increment; Control room "add" and
  "undo" use it. Typing directly into a score cell still sets the value (last write wins).
- localStorage becomes a read cache for startup, under a new key; the old data is left untouched. BroadcastChannel is removed; Firebase does that job.

**Login**
- One shared Firebase email/password account. The screen asks for both, so the email stays out of
  the public code.
- The hash in `auth.ts` is removed. Sign-in persists across refreshes; a "Sign out" button is added.
- Security rules: public read on `/party`; write only for that account's UID. "Any signed-in user"
  is not enough, because Firebase allows self sign-up by default.
- Rules live in `database.rules.json` and are pasted into the Firebase console.

**First run.** On first sign-in with an empty database, the Control room uploads that browser's
current data, so existing scores carry over. Sign in first from the computer that has the real scores.

**Connection loss.** Control room shows "Offline" when disconnected. Changes made offline are sent on
reconnect, but are lost if the tab is closed first. Failed writes show an error.

**Config.** `VITE_FIREBASE_*` values in `.env` (already committed; these are not secrets) and so
are picked up by Vercel builds. The password is never stored in the repo.

## Needed from the owner
Create a Firebase project, enable Realtime Database and Email/Password sign-in, add one user, then
provide the web config and the user's UID. Not the password.

## Verification
`npm run typecheck` and `npm run build`; then two different browsers: live sync, simultaneous
points, refresh while offline, and a signed-out write being rejected.

## Docs
Update README.md and CLAUDE.md, which currently describe same-browser-only sync.
