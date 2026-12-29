# PilotSight — Run & Verification Steps

This file lists how to run the browser game and what to check for each part that is implemented (Phases 1–4).

## 1. Prerequisites

- Node.js 18+ and npm.
- A modern browser with WebGL2 and camera support (Chrome/Edge recommended).
- A webcam for head aim calibration (optional; mouse aim works without one).

## 2. Install

```bash
cd "C:/Pilotsight Game"
npm install
```

If `npm install` fails with a registry error, check `.npmrc` (project-local) sets
`registry=https://registry.npmjs.org/`.

## 3. Typecheck / tests / build

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # next build
```

All three should pass. Tests cover the lock state machine.

## 4. Run the dev server

```bash
npm run dev
```

Opens http://127.0.0.1:3000. Use 127.0.0.1 (not 0.0.0.0).

## 5. Pages to check

| Route | What to check |
|---|---|
| `/` | Landing, hero scene, mode cards, how-it-works. |
| `/play` | Preflight overlay: Launch / Calibrate / Missions, aim choice (gaze if calibrated else mouse). |
| `/play?mode=dogfight` | Game runs, HUD, aim, lock, fire. |
| `/calibration` | Camera preview, head-outline alignment (hold 1.5 s), aim test, save. |
| `/missions` | Mode cards + 6 campaign missions with unlock state. |
| `/dashboard` | Rank, XP, credits, mode bests, recent runs. |
| `/hangar` | 4 aircraft, unlock by XP, equip. |
| `/leaderboard` | Local bests per mode/mission. |
| `/settings` | All settings fields + reset. |
| `/results` | Last run stats + coach note. |
| `/tutorial` | Controls and steps. |
| `/login` | Guest-mode note. |

## 6. Gameplay checks

- Launch dogfight with mouse aim: reticle follows mouse, lock ring fills on target, Space fires.
- Pause with P or Esc; resume; end run shows game-over overlay with stats.
- Score/XP/bests update in dashboard after a run.
- Campaign mission unlock: complete mission 1 to unlock mission 2.
- Boss mode / campaign boss: weak points, phases.
- Survival: waves increase.
- Training: 12 targets, hold 0.55 s each.

## 7. Head tracking checks (needs camera)

- Calibrate: enable camera, put your head in the outline, hold still for 1.5 s, run the aim test.
- After calibration, `/play` offers head aim; aim test follows moving dots.
- In game, reticle follows head movement; lock completes and fires on its own; aim chip shows source.

## 8. 2D fallback

- Disable WebGL (browser flag) or force context loss; game switches to flat 2D view; aim/lock/fire still work; notice shown.

## 9. Troubleshooting

- Camera denied: use mouse aim (Skip button).
- No WebGL: automatic 2D fallback.
- Port in use: change `-p` in `npm run dev`.
- Stale progress: clear localStorage key `pilotsight-v1` or use Settings → Reset progress.
- Stale calibration: Settings → Recalibrate or clear `pilotsight-calibration-v1`.
