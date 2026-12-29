# PilotSight — Website Game Plan

## 1. What PilotSight becomes

PilotSight becomes a **browser game about aerial combat that your eyes control**.

- You sit at your computer. The webcam looks at your eyes.
- A targeting reticle on the screen follows your gaze.
- You look at an enemy aircraft until the reticle locks on.
- You press a key or click to fire.
- You play missions in a futuristic fighter cockpit.

The current project is a Python program with Pygame, OpenCV and dlib. It already does pupil detection, 9-point calibration, polynomial regression and a simple shooting test. **We keep that computer-vision work.** We move the game and the eye tracking into the browser and rebuild them with modern tools.

### 1.1 Decisions taken for this plan

| Question | Decision |
| --- | --- |
| Visual style | **Hybrid 3D** — a real-time 3D chase-cockpit view rendered with Three.js: 3D aircraft, cockpit, terrain, lighting and effects, with a glowing vector HUD on top. |
| Game architecture | **Three.js + Phaser 3 together.** Three.js renders the 3D world. Phaser 3 runs the game systems (missions, enemy logic, weapons, scoring, HUD). A shared state layer connects them. The gaze module, FastAPI and Supabase sit under both (see Section 2.7 and Section 10). |
| First platform | **Desktop website first.** Mobile browsers are supported with touch and gyroscope controls. A native Android app comes later. |
| Controls | **Eye tracking as the main aim method, plus manual firing.** Keyboard, mouse, touch and gyro are fallbacks. Auto-fire is an optional accessibility setting. |
| Webcam processing | **All in the browser.** Video frames do not leave the device. Only small numbers (gaze points, scores, events) go to the server. |
| Login | Optional for play. Needed for leaderboards, saved progress and cloud profile. |

### 1.2 Product pillars

1. **Gaze is the game.** Aiming is not a gimmick. Locking on with your eyes is the core skill.
2. **Always start fast.** Landing page → Play Now → quick calibration → flying in under 2 minutes.
3. **Reward steady eyes.** Smooth tracking gives locks. Noisy, jumpy gaze gives lost locks. Good calibration quality directly improves play.
4. **Look like a cockpit, not a webpage.** Every gameplay screen is a dark, glowing, data-rich fighter cockpit.
5. **Personal telemetry.** Each player sees their own accuracy, lock success, reaction time and gaze stability over time.

---

## 2. Visual Identity and Style

The platform must feel **visually elegant and attention-capturing** from the first second.

### 2.1 Mood

Dark, fast, precise. Think a modern fighter-jet HUD at night: deep space-blue, thin glowing lines, crisp typography, careful motion. Not cartoonish, not cluttered, not a generic dark dashboard.

### 2.2 Colour system

| Role | Colour | Use |
| --- | --- | --- |
| Background base | Deep navy `#060B18` → `#0B1A33` | All pages and cockpit sky |
| Panel surface | Translucent navy `rgba(10, 24, 46, 0.72)` | Glass panels, menus |
| Primary accent | Electric cyan `#22E6FF` | HUD lines, locked target, active controls |
| Secondary accent | Afterburner orange `#FF8A3D` | Heat, fire, warnings, CTAs on marketing pages |
| Success | Tracking green `#3DFFA2` | Tracking OK, hit confirmation |
| Caution | Lock yellow `#FFD166` | Acquiring target, calibration progress |
| Danger | Alert red `#FF3B5C` | Tracking lost, incoming attack, boss weak phase |
| Text | Ice white `#EAF4FF`, muted `#8CA3C4` | Headings, body |

Rules: one accent per screen area. Glow only on important elements. Never use pure black or pure white.

### 2.3 Typography

- **Display / headings:** a wide geometric Sci-Fi style font (for example "Orbitron" or "Rajdhani" for a more readable feel), uppercase with wide letter spacing.
- **HUD numbers:** a monospaced font (for example "JetBrains Mono") so numbers do not jump while animating.
- **Body text:** "Inter" or "Rajdhani" at readable size. Keep sentences short.
- Use a small number of sizes: 12, 14, 16, 20, 28, 40, 64. On mobile, minimum body size is 16 px.

### 2.4 Motion language

- Page loads: panels slide and fade in with a short stagger (150 ms steps).
- Buttons: 120 ms ease-out, thin glow on hover, no bounce.
- HUD: subtle scanline, slow radar sweep, soft pulse on the reticle.
- Transitions between site pages and game: a "cockpit boot" wipe — HUD lines draw in, then the scene appears. Keep it under 1 second.
- Respect `prefers-reduced-motion`: replace animations with simple fades.

### 2.5 Signature visuals

- **Cockpit frame overlay:** a 3D cockpit interior (canopy struts, dashboard, glass reflections) with a thin inner vignette.
- **3D world:** sky dome, clouds, terrain with height, sun and fog, all rendered with Three.js. Light and weather change with the environment.
- **Glowing vector HUD:** reticle, lock ring, radar circle, targeting brackets, altitude and speed tapes. All drawn as thin lines with a faint bloom.
- **Target states:** grey outline (idle), yellow brackets (acquiring), cyan outline and glow with lock ring (locked), red flicker (tracking lost).
- **Particles:** tracer rounds, muzzle flash, hit sparks, debris and smoke. Small and fast, never covering the HUD.
- **No stock "dashboard" look.** Use glass panels with thin cyan borders, corner brackets, tiny technical labels (for example `SYS. LOCK 04`).

### 2.6 Assets to produce

- Logo: wordmark "PILOTSIGHT" with a small eye-reticle symbol. SVG.
- Hero scene: real-time 3D cloud sea and fighter flyby rendered with Three.js.
- 3D models in `.glb` format (Draco compressed): player aircraft variants, 6 enemy types, boss with separate weak-point meshes, cockpit interior, allied craft, projectiles and debris.
- Small textures (1K–2K) with emissive maps for engine glow and damage states.
- Environments in 3D: Dawn, Night, Storm, Desert Canyon, Orbital Dusk (sky dome, lighting rig, terrain and cloud settings).
- Reticle designs (3 unlockable), cockpit skins and themes (3 unlockable).
- HUD icons and vector graphics (SVG).
- Sound effects and music tracks (see Section 8).

### 2.7 Three.js and Phaser 3 — one shared game engine

PilotSight uses both libraries as **one engine with two clear jobs**:

```
NEXT.JS + TYPESCRIPT
  Website, navigation, calibration, dashboard and settings
        ↓
PILOTSIGHT GAME ENGINE
  Shared game state and event communication
  ├─ 3D RENDERING — Three.js
  │    Cockpit, aircraft, terrain, lighting, 3D effects
  └─ GAME SYSTEMS — Phaser 3
       Missions, enemy logic, weapons, scoring, HUD
        ↓
GAZE TRACKING MODULE
  MediaPipe + polynomial regression + One Euro filter
        ↓
FASTAPI + SUPABASE
  Accounts, telemetry, progression and leaderboards
```

| Library | Job | What it owns |
| --- | --- | --- |
| Three.js | 3D rendering | WebGL canvas, 3D scene, camera, models, materials, lights, shadows, particles, post-processing |
| Phaser 3 | Game systems | Scene flow, mission rules, enemy AI, spawns, weapons, lock system, scoring, HUD, input, audio cues |
| Shared engine | Connection | Typed game state, event bus, one clock, one update loop |

Rules that stop conflicts:

1. **One renderer per job, no fight over the canvas.** Three.js owns the WebGL canvas on the bottom layer. Phaser uses its Canvas renderer (`Phaser.CANVAS`) with a transparent canvas on top for the HUD and input. Phaser does not use WebGL, so the page has only one WebGL context.
2. **One game loop.** Phaser's scene loop is the only loop. Each frame: Phaser systems update → shared state → `ThreeView.render(state, delta)` draws the 3D world → Phaser HUD draws. Three.js never starts its own `requestAnimationFrame` loop.
3. **Game state lives in one place.** A typed `GameState` (player transform, enemy list with health and lock progress, projectiles, score, timers, lock state) lives in `lib/engine/`. Phaser writes it. Three.js reads it. Neither keeps a hidden copy.
4. **Targets are 3D, aim is in screen pixels.** Enemies have 3D positions. Three.js projects them to screen pixels each frame. Gaze aim and lock logic use those screen pixels with a small tolerance. The lock ring, HUD brackets and hit tests then stay aligned with what the player sees.
5. **Input belongs to Phaser.** Phaser handles keyboard, mouse and touch on its top layer. Phaser input does not use Three.js camera rays. Fire is an input event into the engine.
6. **No direct imports.** `lib/three/` does not import `lib/game/`, and `lib/game/` does not import `lib/three/`. Both import shared types from `lib/engine/`. Gameplay logic can then be tested without WebGL.
7. **Pause works for both.** Pause freezes the Phaser clock and stops `ThreeView.render`. A hidden tab pauses both. The gaze confidence check stays on.
8. **Clean exit.** Leaving `/play` disposes Three.js geometries, textures and the WebGL context, and shuts down Phaser scenes. This prevents memory leaks and WebGL context-limit errors.

Outside gameplay, the landing hero (`/`) and the hangar preview (`/hangar`) use a Three.js scene alone, with no Phaser. They load Three.js on demand (dynamic import) and use a 2D fallback when WebGL is missing or slow.

**Fallback.** If WebGL is missing or the context is lost, the game switches to a flat 2D mode drawn by Phaser only. Aim, lock and fire work the same. The player sees a small notice.

**Performance budget.** 60 fps on a normal laptop with the 3D scene and HUD. Quality setting Low cuts particle counts and shadows, draws fewer clouds and renders at 0.75x resolution.

---

## 3. Platform Structure (Website Map)

Single Next.js app with a shared shell. The game runs full-screen in the browser on a dedicated route.

| Route | Page | Purpose |
| --- | --- | --- |
| `/` | Landing | Introduction, animated hero, feature highlights, short trailer/demo loop, Play Now |
| `/login` | Login | Email magic link and Google sign-in. "Continue as guest" option |
| `/dashboard` | Dashboard | Profile, rank, XP progress, statistics, recent missions, achievements |
| `/hangar` | Hangar | Choose aircraft, view stats, buy/equip skins, reticles, cockpit themes |
| `/missions` | Missions | Campaign map and the 5 game modes with unlock states and best scores |
| `/calibration` | Calibration | Camera permission, face check guide, 9-point calibration, quality report, test |
| `/play` | Game | Full-screen gameplay. Loads chosen mode, aircraft and settings |
| `/results` | Results | Mission score, accuracy, reaction time, lock success, gaze stability, XP gained, retry/next |
| `/leaderboard` | Leaderboard | Global and friends ranking per mode; filter by score, accuracy, reaction time |
| `/settings` | Settings | Controls, sensitivity, smoothing, blink action, audio, graphics quality, camera |
| `/tutorial` | Tutorial | Short interactive first-time guide (overlay on first play, plus this page) |

### 3.1 Landing page design

Sections in order:

1. **Hero.** Full-viewport 3D sky scene (cloud sea, horizon, a fighter flyby and a gaze reticle that follows the mouse as a preview), rendered with Three.js and a 2D fallback. Big title, one-line tagline, primary button **PLAY NOW** and secondary **See How It Works**.
2. **How it works.** Three cards: Calibrate → Track → Lock & Fire. Small animated icons.
3. **Game modes.** Five cards, one per mode, each with a still image or short loop and one-line description.
4. **Your eyes are the joystick.** Short explanation of gaze calibration and privacy: "Video stays on your device."
5. **Progression teaser.** Ranks, aircraft, achievements strip.
6. **Leaderboard teaser.** Top 5 pilots live from the API.
7. **Footer.** Links, privacy note, credits.

Rules: the page must reach Play Now in one click. Keep scrolling short. On mobile, the hero shrinks to fit and the button stays visible.

### 3.2 First-run flow

```
Landing → Play Now
  → guest? (Continue as guest / Login)
  → browser asks for camera permission
  → camera check page (face in frame, light check, confidence meter)
  → 9-point calibration (about 25 seconds)
  → calibration quality report (Good / Fair / Poor + retry)
  → quick aim test (follow 3 moving dots)
  → Tutorial overlay (first time only)
  → Game
```

A returning player with saved calibration skips straight to the game. A saved calibration is tied to the device and screen size; if the screen size changes, ask to recalibrate.

### 3.3 Navigation shell (outside the game)

- Top bar: logo, Dashboard, Missions, Hangar, Leaderboard, Settings, profile chip (rank icon, XP bar, name).
- Left collapsible icon rail on desktop for fast jumps. Bottom tab bar on mobile.
- Game route has no shell. It is full-screen with its own pause menu.
- All shells use the glass-panel style and the dark navy background.

---

## 4. Game Design

### 4.1 Camera and view

- **3D chase cockpit view:** you sit in a 3D cockpit. A Three.js camera flies forward with slight banking and lag. Enemies are 3D aircraft in front of the camera.
- **The engine creates the world.** Enemy positions, patrol paths and spawn points use 3D coordinates. The camera follows the player state. Aim uses each target's on-screen position, because gaze is measured in screen pixels.
- **Cockpit and world** are drawn in Three.js: models, lighting, fog, terrain, sky and particles. The camera turns slightly toward gaze for immersion (small amount, can be turned off for comfort).
- **Game systems run in Phaser 3:** mission rules, enemy logic, spawns, weapons, lock system, scoring, HUD and input. Phaser sends the state to Three.js each frame and draws the HUD on its own transparent canvas above the 3D view.
- **Three.js has no gameplay logic.** It is a view: it shows what the engine state says. See Section 2.7.

### 4.2 Core gaze-to-engagement system

This is the key mechanic. Looking at an enemy does **not** destroy it.

States of the reticle:

| State | Colour | Meaning |
| --- | --- | --- |
| TRACKING | Green | Gaze is stable. No target in the acquisition zone. |
| ACQUIRING TARGET | Yellow | Reticle is inside a target's acquisition radius. Lock ring grows. |
| TARGET LOCKED | Cyan | Lock ring is full. Target glows. You can fire. |
| TRACKING LOST | Red | Face lost, blink or unreliable frames. Lock decays. |

Flow:

1. **Eye tracking** gives a raw gaze point each frame (about 30 times per second).
2. **Stabilisation.** Apply smoothing (configurable, default medium), reject low-confidence frames, clamp out-of-range jumps.
3. **Target acquisition.** If the reticle is within a target's acquisition radius, that target becomes the active candidate.
4. **Lock progress.** A circular lock indicator fills while the reticle stays on the target. Each enemy type has its own lock time (for example Scout 0.6 s, Fighter 1.0 s, Heavy 1.6 s, Boss weak point 1.2 s). The progress pauses or slowly decays if gaze leaves, with a short grace period (about 250 ms) for small fluctuations.
5. **Target locked.** The reticle turns cyan, the target gets a glowing outline, and a lock tone plays. Cyber/vision impaired users can also enable a spoken or vibration-free visual signal.
6. **Fire.** The player presses Space / left mouse / fire button, or uses the optional blink gesture, or uses auto-fire if enabled. Only a locked target can be hit by the primary weapon. Firing without a lock is a miss and counts in accuracy.
7. **Hit confirmation.** Tracer flies to the target, impact animation plays, target health drops, score adds up, HUD flashes, telemetry records the event.

Additional rules:

- The visible **lock ring** is drawn around the target, not only around the reticle, so the player sees which enemy is being acquired.
- **Lock retention:** a short time window keeps the lock if gaze briefly slips. Length is configurable (default 300 ms).
- **Weapon heat / cooldown:** each shot adds heat. If heat is full, the player waits for it to cool. This stops rapid-fire spam.
- **Multiple targets:** the lock goes to the target nearest to the gaze point inside the acquisition radius. Switching target resets progress on the new target.
- **No single noisy point can hit.** Hits require a completed lock, a manual fire action, and a target inside the reticle tolerance at the moment of firing.

### 4.3 Enemy types

| Enemy | Look | Speed | Movement | Health | Lock time | Role |
| --- | --- | --- | --- | --- | --- | --- |
| Scout | Small, thin, bright engine | Fast | Straight passes, quick jinks | 1 | 0.6 s | Easy targets, swarm in numbers |
| Fighter | Medium, angular | Medium | Banking curves, weaves across view | 2 | 1.0 s | Core enemy |
| Heavy Bomber | Large, slow, twin engines | Slow | Slow straight runs, turrets | 4 | 1.6 s | Tough target, high score |
| Interceptor ("Dodger") | Sleek, fast | Very fast | Breaks away when lock starts; must be re-tracked | 2 | 0.9 s | Tests tracking stability |
| Electronic Jammer | Medium with pulse ring | Medium | Circles near edges | 3 | 1.4 s | Adds gaze jitter / HUD static while alive |
| Boss | Large multi-zone craft | Varies by phase | Phases with patterns | Many | 1.2 s per weak point | End of campaign mission or boss mode |

Each enemy has: spawn path, attack behaviour (fires at player, or moves toward player for damage), score value, XP value and hit effects.

### 4.4 Player aircraft

Base stats: hull (health), handling (how fast the camera turns toward gaze), weapon damage, heat capacity, shield regen. Aircraft are unlocked through progression and change how the game feels. See Section 7.

### 4.5 Environment

Five themed backdrops reused across modes: Dawn, Night, Storm, Desert Canyon, Orbital Dusk. Each changes sky colours, cloud density, wind particles and optional hazards (storm lightning flashes, low visibility fog). Hazards change visibility, which makes gaze tracking harder — a fair, thematic difficulty.

### 4.6 Game modes

**Mode 1 — Dogfight.** Free combat. Enemies spawn continuously at a chosen difficulty. Best for learning and for warm-ups. Ends after a target kill count or a timer, or when the player presses "End sortie". Score, accuracy and lock stats saved.

**Mode 2 — Survival.** Endless waves. Every wave adds more enemies and faster enemies. Player has limited hull and slow repair between waves. Special enemies (Jammers, Interceptors) appear from wave 3. Run ends when hull reaches zero. Global leaderboard by wave reached and score.

**Mode 3 — Boss Battle.** One large boss with several weak points at different positions on the craft. The boss has phases (for example: shield phase, exposed core phase, rage phase). Weak points open for a short time and must be locked with steady gaze. Boss health bar with weak-point markers. Ends on boss death or player destruction. Time bonus for fast kills.

**Mode 4 — Gaze Training.** A calm, guided drill. Targets appear at screen positions (center, corners, edges, random). The player must look at each one and hold until locked. Measures reaction time, off-target error in pixels, gaze stability and missed targets. Produces a detailed report with charts and tips. No enemies, no damage. Also the recommended warm-up before ranked play. This mode also gives calibration quality scores.

**Mode 5 — Campaign.** A chain of missions with briefings, objectives and story text. Example campaign ("Operation First Light", 6 missions):
1. **Warm-up Flight** — destroy 5 scouts before the timer ends.
2. **Patrol Intercept** — defend an allied craft from fighters.
3. **Storm Run** — fly a Night/Storm environment with low visibility.
4. **Bomber Hunt** — destroy 3 heavy bombers while avoiding fire.
5. **The Jammer** — destroy a jammer that adds HUD noise.
6. **Finale: Leviathan** — boss mission.

Each mission has: an animated briefing screen (title, objective text, threat level, environment preview), 1–4 objectives, a fail condition and a star rating (time, accuracy, hull remaining). Completion unlocks the next mission, XP, credits and sometimes aircraft or cosmetics.

---

## 5. HUD and In-Game Interface

The HUD sits over the scene. It must be readable at a glance and never block the center.

### 5.1 Layout

- **Top-left:** score, multiplier, combo streak.
- **Top-center:** mission objective, timer or wave counter, lock state text ("TRACKING", "ACQUIRING TARGET", "TARGET LOCKED", "TRACKING LOST").
- **Top-right:** pause button, camera confidence chip (green/yellow/red with a small face icon).
- **Bottom-left:** hull bar, shield bar, weapon heat bar.
- **Bottom-center:** weapon status, fire prompt when locked ("SPACE — FIRE").
- **Bottom-right:** circular radar with enemy blips, threat colour, and a direction arrow for off-screen enemies. Above it: altitude and speed as scrolling tapes.
- **Center:** reticle with lock ring. Target brackets on the enemy being acquired or locked.
- **Edges:** subtle warning flash when the player is under fire or hull is low.

### 5.2 Lock indicator details

- A thin ring around the target that fills clockwise as lock progresses.
- Percentage or tick marks at 25 / 50 / 75%.
- When full: ring snaps closed, target outline turns cyan and pulses once, lock tone plays.
- On gaze slip: ring shakes and turns yellow again until lock retention expires, then red flicker on the reticle edge.
- Optionally show small text under the ring: enemy type and lock time remaining.

### 5.3 Pause menu

Overlay with: Resume, Restart, Settings (quick controls), Recalibrate (goes to calibration with return to game), Quit to Missions. Pausing freezes the scene and timers but keeps the camera confidence check running so the player can fix their position.

### 5.4 Game over and results screen

- Victory or failure banner with animated cockpit lines.
- Big score number with count-up animation.
- Stat cards: Accuracy, Hits, Misses, Lock Success, Average Reaction Time, Average Lock Time, Gaze Stability, Hull Remaining, Time.
- Performance radar or bar chart comparing this run to the player's average.
- XP bar filling, credits earned, new unlocks shown.
- Buttons: Retry, Next Mission (if any), View Leaderboard, Back to Missions.
- Short AI-style coach note generated from the telemetry rules (no external AI needed): for example "Your lock success was high, but reaction time was slow in the first 10 seconds. Try a short warm-up."

---

## 6. Eye Tracking and Gaze System (Browser)

This is the differentiator. It must be reliable, private and fast.

### 6.1 Technology choice

- **MediaPipe Face Landmarker** (browser, WASM/GPU) for face and eye landmarks, face presence and head pose.
- **Custom gaze estimation** on top of MediaPipe, using the iris/pupil landmarks relative to the eye corners — a browser port of the existing pupil-relative approach.
- **Custom calibration:** keep the **degree-2 polynomial regression** idea. Calibration samples (eye features → screen point) train two small regression models (X and Y) in JavaScript. Use ridge regularisation (small penalty) for stability with little data. Save the model as JSON in `localStorage` per device and per screen size.
- **Optional later:** keep the dlib/OpenCV Python pipeline as an offline research tool to compare accuracy. Do not deploy it for play.

Why not MediaPipe gaze directly? MediaPipe gives landmarks, not calibrated screen gaze. It does not know your screen, your seat or your eyes. Our calibration model turns landmarks into screen points for each player.

### 6.2 Processing pipeline

```
getUserMedia (640x480, 30 fps)
  → video frame to MediaPipe Face Landmarker
  → face present? head pose ok? eyes open? lighting ok?
  → eye feature vector (iris position relative to eye box, both eyes fused)
  → confidence score (0..1) from face size, pose, blink, frame quality
  → if confidence < threshold: drop frame
  → smoothing filter (One Euro filter, adjustable strength)
  → polynomial model inference → screen coordinate (x, y)
  → map to game canvas coordinate
  → gaze event to Phaser scene (about 30 updates per second)
```

### 6.3 Gaze stabilisation

- **One Euro filter** for low latency with low jitter. One strength slider in settings (Low / Medium / High) maps to filter parameters.
- **Outlier rejection:** drop points that jump more than a set distance from the last stable point in a single frame.
- **Confidence gating:** frames with low confidence do not move the reticle; they fade it toward red and start the "tracking lost" timer.
- **Calibration-based adaptive sensitivity:** if calibration quality is good, use full range; if fair or poor, slightly reduce gain near edges and show a hint to recalibrate.

### 6.4 Calibration flow

1. Camera permission screen. Explain why the camera is needed and that video stays local.
2. Face check: "Sit about 60 cm from the screen. Keep your head still. Look at the camera." Show a live confidence meter and a small face preview (mirrored, small, hideable).
3. 9-point calibration: points at 10/50/90% of the screen. At each point: a short countdown (1.5 s), then collect 45–60 samples, show a filling ring, then move to the next point.
4. Fit the polynomial models. Compute quality:
   - mean error in pixels (cross-validation),
   - max error,
   - sample coverage,
   - jitter.
   Grade: Good (< 60 px), Fair (60–120 px), Poor (> 120 px) on a 1920 px wide screen. Scale limits by screen width.
5. Quality report with a small heatmap of calibration errors and a Retry button.
6. Aim test: 3 moving dots, confirm the reticle follows them.

### 6.5 Blink detection and optional blink actions

- Blink is detected from eye aspect ratio (landmark distance) falling below a threshold for 150–400 ms.
- Blink action is **off by default**. Options: Fire, Lock boost (start auto-fire only while locked), Pause. Long blinks (> 600 ms) do not trigger actions to avoid accidents.
- Blinks also automatically pause tracking updates for their duration so a blink never causes a lock loss.

### 6.6 Head movement compensation

- Use MediaPipe head pose (yaw/pitch/roll). Small head movements are compensated by shifting the gaze point.
- Large head movements pause tracking with the "tracking lost" state.
- Optional "head aim assist" is off by default and only adjusts edges slightly.

### 6.7 Tracking confidence indicator

A small chip in the HUD (camera icon + bar) always shows the current confidence: green (tracking well), yellow (weak, move closer or fix light), red (lost). Hovering or pausing shows a message: "Face not found", "Too dark", "Eyes closed", "Head turned". These messages give clear actions.

### 6.8 Privacy

- No video or images leave the browser. No recording.
- The camera stops immediately when the game is paused, exited or the tab is hidden.
- Calibration data is stored on the device. Export/import is optional.
- A clear privacy note on the permission screen and in the footer.

### 6.9 Performance targets

- Gaze updates: at least 25 per second on a mid-range laptop.
- Game loop: 60 fps, with gaze inference on a worker or in a separate loop so it never blocks rendering; if the device is slow, reduce webcam resolution to 320×240 first.
- Cold start to interactive landing page: under 2.5 s on a normal connection.

---

## 7. Progression, Scoring and Player Statistics

### 7.1 Score and scoring rules

- Score from kills: base value x enemy type x lock quality bonus (faster clean lock = more points) x combo multiplier.
- Small bonus for accuracy at mission end.
- Time bonus in timed and boss missions.
- Penalties: none for misses beyond accuracy tracking, so players keep trying.

### 7.2 Tracked statistics

Per run telemetry (from the gaze system and game events):

- Shots fired, hits, misses → accuracy.
- Lock attempts, locks completed, lock breaks → lock success rate.
- Average reaction time: time from target appearing to gaze entering its acquisition zone.
- Average lock time: time from entering acquisition zone to a full lock.
- Gaze stability score: standard deviation of gaze while locked, and percentage of frames rejected as unreliable.
- Tracking uptime: percentage of play time with a valid gaze.
- Per-enemy-type hit/miss breakdown.

Per-player aggregates (saved to profile):

- Total score bests per mode and per mission.
- XP, level, rank, credits.
- Accuracy and reaction time trends over time (for dashboard charts).
- Achievements (for example: "First Blood" first kill, "Steady Hand" 10 locks in a row without a break, "Quick Draw" reaction under 400 ms, "Perfect Sortie" 100% accuracy, "Boss Slayer", "Calibrated Pro" Good quality calibration).

### 7.3 XP, ranks and unlocks

- XP from missions, kills, daily challenges and training mode.
- **Ranks:** Cadet → Ensign → Wingman → Flight Lead → Squadron Leader → Ace → Apex. Each rank shows an insignia.
- **Aircraft** (unlock via XP or credits): Start with "Valkyrie MK-I". Unlock "Thunderbolt" (higher damage), "Ghost" (higher stability, wider lock grace), "Solaris" (faster heat cooling). Each has trade-offs.
- **Cosmetics:** 3 reticle designs, 3 cockpit themes, aircraft skins. No pay-to-win, no payments in first release.
- **Daily challenges:** 3 simple goals per day (for example "15 locks today", "2 bombing runs", "Train for 60 seconds"). Refresh daily.

### 7.4 Leaderboard

- Global and friends (friends later; first release global only, plus "near me" rank).
- Per mode and per mission.
- Sort by score (default), accuracy, reaction time, wave reached.
- Anti-cheat basics: server validates score ranges and requires a run session token; suspicious runs go to a review flag.

---

## 8. Audio and Music

- **Music:** two looping tracks (menu ambient "hangar hum", and in-game adaptive combat music). Adaptive means layers fade in with threat level.
- **SFX:** lock progress tick (rising pitch), lock complete tone, lock lost tone, cannon fire, hit impact, explosion, enemy alert, hull hit, missile warning, UI clicks, calibration point confirm, calibration complete chime, rank up fanfare.
- Built with the Web Audio API through a small audio manager. Must start only after a user gesture (browser rule).
- Separate sliders for Master, Music, SFX. Mute on pause. Sound off by default on the landing page.

---

## 9. Controls and Accessibility

### 9.1 Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Aim | Eye tracking (primary) or mouse (fallback) | Touch drag or gyroscope or eye tracking in supported browsers |
| Fire | Space, left click, or optional blink | Tap fire button |
| Pause | Esc or P | Pause button |
| Recalibrate | R (quick) | Menu button |

Settings allow: choose aim source (Gaze / Mouse / Touch / Gyro), auto-fire on/off (for accessibility, with lock still required), blink action, smoothing, sensitivity, invert gyro, HUD size, colour-blind HUD palette.

### 9.2 Accessibility

- Colour-blind safe HUD palette option (state is also shown by text and shape, not only colour).
- Keyboard-only navigation for all site pages.
- High-contrast text and minimum 16 px body text.
- Reduced motion mode.
- Auto-fire mode so players who cannot click quickly still play.
- All critical audio cues have visual versions.
- Full mouse fallback for people without a webcam or for light sensitivity.

---

## 10. Technical Architecture

### 10.1 Stack

| Layer | Technology | Reason |
| --- | --- | --- |
| Frontend | Next.js (App Router) + TypeScript | Fast site, routing, good deployment |
| Styling | Tailwind CSS + small custom CSS for HUD-like details | Fast, consistent |
| Game engine (systems) | Phaser 3 (Canvas renderer for HUD and input) | Scene flow, missions, enemy logic, weapons, scoring, HUD |
| 3D rendering | Three.js (WebGL) | Cockpit, aircraft, terrain, lighting, 3D effects |
| Engine bridge | Shared game state + event bus (`lib/engine/`) | One state and one update loop between Three.js and Phaser |
| Eye tracking | MediaPipe Face Landmarker (Tasks Vision) in browser | Reliable face/eye landmarks, GPU speed |
| Gaze maths | Custom TypeScript module | Keeps our polynomial calibration work |
| State | Zustand for UI/game settings; engine state (`GameState`) inside game | Light, simple |
| Backend | FastAPI (Python) | Team already uses Python, simple API |
| Database | PostgreSQL (via Supabase) | Reliable, easy auth and hosting |
| Auth | Supabase Auth (Google + email magic link) | Free tier, JWT for FastAPI |
| Realtime | None in first release; polling for leaderboard | Keep simple |
| Deployment | Vercel (Next.js) + Render (FastAPI) + Supabase (DB/Auth) | Low cost, fast |
| Charts | Recharts or simple SVG charts | Results and dashboard stats |

### 10.2 High-level flow

```
Browser (Next.js)
  ├─ Site pages (landing, dashboard, hangar, missions, settings...)
  │    └─ Three.js scenes (hero, hangar preview)
  ├─ /play route
  │    ├─ GazeTracker module (camera → MediaPipe → filter → model → gaze point)
  │    └─ PilotSight Game Engine
  │         ├─ Phaser 3: scene flow, missions, enemy logic, weapons, scoring, HUD, input
  │         ├─ Shared state + events (lib/engine/)
  │         └─ Three.js view: cockpit, aircraft, terrain, lighting, effects
  │              └─ session telemetry → RunRecorder
  └─ API client → FastAPI → PostgreSQL
```

### 10.3 Frontend module boundaries

- `lib/gaze/`: camera, faceLandmarker wrapper, feature extractor, calibration, regression, oneEuroFilter, blinkDetector, confidence, types.
- `lib/engine/`: shared `GameState` and event types, the `GameEngine` bridge, target screen-projection helpers, `RunRecorder` interface. No rendering code.
- `lib/game/`: Phaser config (Canvas renderer, transparent), scenes (Boot, Briefing, Play, Pause overlay is DOM, Results), systems (MissionSystem, SpawnDirector, EnemyAI, WeaponSystem, LockSystem, ScoreSystem, HudScene, RadarSystem, AudioManager), input bindings. Writes to `GameState`.
- `lib/three/`: Three.js renderer, scene manager, camera rig, models and materials, environment builders (Dawn, Night, Storm, Desert Canyon, Orbital Dusk), light and weather, effects, target highlight, `ThreeView.render(state, delta)`. Reads `GameState`. Also used alone for the landing hero and hangar preview.
- `lib/api/`: typed API client.
- `lib/store/`: settings, profile cache, run result.
- `components/`: shared UI components (GlassPanel, HudButton, RankBadge, StatCard, Chart, ModeCard).

Dependency direction: gaze → engine state → Phaser systems and Three.js view. `lib/game/` and `lib/three/` do not import each other. The gaze module consumes `GameState` (lock state, target screen position) through the engine API.

The gaze module has **no Phaser dependency** and exposes an interface: `start()`, `stop()`, `calibrate()`, `onGaze(callback)`, `getConfidence()`, `getState()`. This lets us swap aim sources (mouse, touch, gyro) with the same interface.

### 10.4 Backend API (FastAPI)

Base path `/api/v1`. Auth via Supabase JWT in `Authorization` header. Guests can submit scores only with a guest token (no leaderboard entry, or a separate guest board).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/profile` | Player profile, rank, XP, credits |
| PATCH | `/profile` | Update display name, settings sync (optional) |
| GET | `/runs` | Recent runs for current player |
| POST | `/runs/start` | Create run session, returns `run_id` and token |
| POST | `/runs/{id}/complete` | Submit final stats and score; server validates and saves |
| GET | `/leaderboard?mode=&mission=&sort=` | Leaderboard page |
| GET | `/missions/progress` | Campaign and mode bests, unlocks |
| POST | `/missions/progress` | Save mission completion (also done inside run completion) |
| GET | `/hangar` | Owned aircraft, equipped items, cosmetics |
| POST | `/hangar/equip` | Equip aircraft / skin / reticle / theme |
| POST | `/hangar/unlock` | Spend credits/XP to unlock |
| GET | `/challenges/daily` | Today's 3 challenges and progress |
| POST | `/challenges/daily/claim` | Claim reward |
| GET | `/stats/summary` | Aggregated stats and trends for dashboard |
| GET | `/health` | Health check |

Server-side validation of run stats: max kills per second limits, score caps by mode and difficulty, accuracy between 0 and 100, required fields present, reasonable timestamps. Store raw summary and computed values.

### 10.5 Database schema (main tables)

- `players` (id = auth user id, display_name, xp, level, rank, credits, created_at, settings_json).
- `runs` (id, player_id, mode, mission_id, started_at, ended_at, score, accuracy, shots, hits, lock_attempts, locks_completed, avg_reaction_ms, avg_lock_ms, gaze_stability, tracking_uptime, hull_remaining, wave_reached, stats_json).
- `run_sessions` (id, player_id, mode, mission_id, started_at, completed, token_hash).
- `mission_progress` (player_id, mission_id, best_score, best_time, stars, completed_at).
- `player_aircraft` (player_id, aircraft_id, unlocked_at, equipped).
- `player_cosmetics` (player_id, item_id, unlocked_at, equipped).
- `achievements` and `player_achievements`.
- `challenges` and `player_challenges`.
- `leaderboard_entries` (can be a view over `runs`, plus an index on mode, mission_id, score desc).
- `calibration_profiles` (optional, device label + quality metrics only, not raw images; could stay local-only).

### 10.6 Repo structure after migration

```
pilotsight/
  apps/
    web/                  # Next.js app (site + game)
      app/                # routes
      components/
      lib/gaze/
      lib/engine/
      lib/game/
      lib/three/
      public/assets/      # models (.glb), textures, audio, fonts
    api/                  # FastAPI app
      app/
        main.py
        routers/
        models/
        services/
        auth.py
      alembic/            # migrations
  legacy-python/          # existing app/, calibration.py, research tools (kept for reference)
  docs/
  plan.md
```

The existing Python files move to `legacy-python/` so the CV research is not lost.

### 10.7 Migration map from the current project

| Existing | New home |
| --- | --- |
| `calibration.py` 9-point flow + sampling | Browser calibration page with the same point layout and sampling logic |
| `find_pupil_center` + relative pupil position | Browser feature extraction (MediaPipe iris/landmarks) + optional comparison test |
| Polynomial regression training (`train_gaze_model`) | TypeScript regression trainer in `lib/gaze/regression.ts`, saved as JSON |
| `gaze_model_x/y.pkl` | Not needed for web. Kept in legacy for comparison |
| `app/real.py`, `app/try.py` | Rebuilt as engine scenes: Phaser controls flow (Boot, Briefing, Play, Results), Three.js draws the 3D world |
| Pygame drawing (HUD, reticle, particles) | HUD, reticle and radar in Phaser 3 (`HudScene`, vector graphics). Particles, tracers, explosions and world rendering in Three.js |
| Pygame mixer sounds | Web Audio API + `public/assets/audio` |
| `gaze_sim_log.csv` | `RunRecorder` → API → `runs` table |
| dlib model file | Not shipped to users (too large, not needed). MediaPipe model files loaded from `public/models/` |
| `sound/machine-gun-01.wav` | Reuse as base fire sound; add more SFX |

### 10.8 First release architecture note

First public version can run **without a backend** in guest mode: scores saved in `localStorage`, leaderboard hidden. Backend adds accounts and global leaderboards in Phase 5. Build the frontend so guest and logged-in flows use the same interfaces.

---

## 11. Development Roadmap

Phases are ordered so each one produces something usable.

### Phase 0 — Setup (short)
- Create Next.js app, TypeScript, Tailwind, lint and formatting.
- Create `legacy-python/` and move old files there.
- Set up the `/play` engine skeleton: Three.js canvas at the bottom, Phaser Canvas canvas on top, shared state and one update loop. Test with a placeholder 3D cube and a placeholder HUD reticle.
- Add design tokens (colours, fonts, spacing) and base UI components.

### Phase 1 — Visual foundation and site pages
- Landing page with animated hero and all sections. Hero 3D scene built with Three.js (lazy loaded) with a 2D fallback.
- Engine skeleton: Three.js view + Phaser systems + shared state, one loop, one WebGL context.
- Shell navigation, page layouts with mock data for Dashboard, Hangar, Missions, Leaderboard, Settings.
- Typography, glass panels, motion and reduced-motion support.
- Goal: the site already looks like a finished, premium product with mock data.

### Phase 2 — Eye tracking in the browser
- Camera permission page and MediaPipe loading with progress.
- Face check screen with confidence meter.
- 9-point calibration and quality report.
- TypeScript regression model and One Euro filter.
- Aim test page.
- Goal: reticle follows eyes smoothly at 25+ updates per second on a normal laptop.

### Phase 3 — Core gameplay (Dogfight first)
- Three.js 3D scene: cockpit, player aircraft, terrain, sky, lighting and effects.
- Phaser systems driving the scene: enemy logic, lock system, weapons, scoring and HUD.
- Scout and Fighter enemies with movement and firing.
- Lock system (acquiring, locked, lost, retention, per-enemy lock time).
- Manual firing, weapon heat, hit feedback, explosions.
- HUD: reticle, lock ring, radar, hull, heat, confidence, objective.
- Pause menu and game over.
- Goal: one fun, complete playable loop.

### Phase 4 — Modes
- Survival with waves and difficulty curve.
- Boss battle with weak points and phases.
- Gaze Training with detailed report.
- Campaign with 6 missions, briefings and star ratings.
- Heavy, Interceptor and Jammer enemies.
- Environment themes and hazards.
- Goal: all five modes playable.

### Phase 5 — Backend and accounts
- Supabase project, auth (Google + email link), FastAPI service.
- Profile, runs, leaderboard, mission progress, hangar and stats endpoints.
- Guest mode plus migration of guest scores on login.
- Anti-cheat validation.
- Goal: leaderboards and saved progress work across devices.

### Phase 6 — Progression and polish
- XP, ranks, credits, aircraft unlocks, cosmetics, achievements, daily challenges.
- Three.js hangar aircraft preview and results background particles.
- Results screen with charts and coach notes.
- Dashboard stats and trends.
- Audio: full SFX set and adaptive music.
- Tutorial flow and first-run guidance.
- Goal: the game feels like a full product.

### Phase 7 — Deployment and mobile browsers
- Deploy web to Vercel, API to Render, database on Supabase, custom domain, HTTPS.
- PWA install support and offline shell for the site (not gameplay).
- Touch and gyroscope aim controls for mobile browsers.
- Performance pass on low-end laptops and phones.
- Analytics (privacy-friendly), error tracking.
- Goal: public launch.

### Phase 8 — Later
- Native Android app with CameraX and MediaPipe.
- Optional 3D cockpit camera modes, 3D boss intro cutscene and 3D briefing scenes (Three.js).
- Friends and leaderboards with friends.
- More campaign chapters, aircraft and bosses.
- Optional cloud sync of calibration profiles (quality metrics only).

---

## 12. Testing and Quality

- **Unit tests (Vitest):** regression model math, filter math, lock state machine, scoring, server validation.
- **Component tests:** key UI components and calibration flow steps with mocked camera.
- **Gaze simulation harness:** a fake gaze provider (mouse-driven or scripted points) that drives the game with no webcam. This makes gameplay and lock logic testable in CI and lets anyone try the game without a camera.
- **Engine checks:** headless test of the engine state with fake input; smoke test that `/play` creates one WebGL context only; FPS check on a low-end laptop.
- **Manual test checklist:** lighting conditions, glasses, different screen sizes, laptop and desktop webcams, Chrome/Edge/Firefox/Safari.
- **Performance budget:** 60 fps in game, gaze updates 25+ per second, landing page LCP under 2.5 s.
- **Playtesting plan:** 10 first-time players. Measure time to first lock and time to first kill. Target: first lock under 2 minutes from opening the site.

---

## 13. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| Gaze accuracy is too low on some webcams/lighting | Confidence gating, clear fix hints, quality report, mouse fallback, adaptive sensitivity. Allow larger acquisition radius on low-quality calibration. |
| Browser performance drops with MediaPipe + Three.js + Phaser together | Run inference at lower resolution, throttle inference to 24–30 Hz, use a worker, quality setting to reduce particles, shadows and render resolution. |
| Calibration takes too long on first visit | Keep 9 points but shorten countdown; let players proceed with "Fair" quality; save calibration per device; quick 5-point recalibration option later. |
| Low-light or backlight conditions | Face check screen explains lighting; confidence messages give specific fixes; brightness hint overlay on camera check. |
| Motion sickness from camera turning with gaze | Small camera response, on/off toggle, reduced motion mode. |
| Cheating on leaderboards | Server-side validation, run session tokens, score caps. |
| Phaser + React state mismatch | Keep game state in the engine layer; use a thin bridge (events) to React for menus and results only. |
| Three.js and Phaser clash over canvases, input or the loop | Clear ownership: Three.js draws the 3D view, Phaser runs systems and HUD on a transparent Canvas canvas, one loop owned by Phaser, no cross imports, one WebGL context, cleanup on exit, 2D fallback if WebGL is missing. |
| Scope creep | Follow phases. Launch with Phases 1–4 as playable release, then 5–7. |

---

## 14. Definition of Done for the First Playable Release (Phases 1–4)

- Landing page with hero and Play Now works on desktop and mobile. The Three.js hero runs and falls back to 2D when WebGL is missing or slow.
- Player can grant camera, calibrate in under 45 seconds, see quality report, and pass the aim test.
- Dogfight, Survival, Boss, Gaze Training and Campaign (6 missions) are playable.
- Lock system works: acquiring, locked, lost, retention, per-enemy lock time, manual fire.
- HUD includes reticle, lock ring, radar, hull, weapon heat, objective, confidence.
- Pause menu, game over and results screen with full stats.
- Progress for the session is saved locally (guest). No account needed to play.
- The game runs at 60 fps on a normal laptop and 25+ gaze updates per second.
- Three.js renders the 3D world and Phaser runs systems and HUD with one WebGL context and a working 2D fallback.
- A simulated-gaze mode exists for testing and for players without a camera (mouse fallback).
- Looks like a cockpit: dark cockpit visual style, motion, particles, sound effects.

## 15. Definition of Done for the Full Launch (Phases 5–7)

- Accounts, cloud progress and global leaderboards work.
- XP, ranks, aircraft unlocks, cosmetics, achievements and daily challenges work.
- Dashboard shows real stats and trends with charts.
- Tutorial and coach notes guide new players.
- Deployed on HTTPS with custom domain. PWA install works.
- Mobile browsers play with touch and gyro aim.
- Privacy page and camera explanation are clear. No webcam data leaves the device.
