# PilotSight — Head-Tracked Aerial Combat

PilotSight is a browser dogfighting game. You aim with your head. A webcam and MediaPipe read your head in the browser, and a saved center pose turns head movement into aim. Video stays on your device.

The repo also holds `legacy-python/`, the old Python prototype. It uses the same head-aim model now.

## Browser game (Next.js)

### Highlights

- **Head tracking:** MediaPipe Face Landmarker reads head landmarks in the browser. Any head move (turn, nod, tilt, shift, lean) moves the aim.
- **One-step calibration:** Put your head in the outline and hold still for 1.5 s. PilotSight saves your center pose in `localStorage`. No dot routine.
- **Aim and fire:** Hold your head on a target until the lock ring closes. Head tracking fires on lock. Mouse aim is the fallback and fires with Space or click.
- **3D view:** Three.js renders the 3D world. Phaser runs the game systems and draws the HUD.
- **Privacy:** No frames, images or recordings leave the browser.

### Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000.

Other checks:

```bash
npm run typecheck
npm test
npm run build
```

### Structure

```
app/                  Next.js pages (/, /play, /calibration, /tutorial, /settings, ...)
components/           Shared React components
lib/gaze/             Camera, MediaPipe face tracking, head features, head model, filter
lib/engine/           Game state, lock system, enemy AI, scoring
lib/three/            Three.js 3D view
lib/game/             Phaser scenes and audio
legacy-python/        Python prototype (head tracking, Pygame shooting test)
tests/                Lock state machine tests
```

### Calibration file

`lib/gaze/headModel.ts` defines the model (`version: 3`, `type: "head3d"`). `lib/gaze/storage.ts` saves it under the `pilotsight-calibration-v1` key. Old calibration data is ignored. Run calibration again after an update.

## Python prototype (`legacy-python/`)

### Install

```bash
cd legacy-python
pip install -r requirements.txt
```

### Head alignment

```bash
cd app
python calibration.py
```

Put your head inside the outline. Hold still for 1.5 s. The script saves `models/head_model.pkl` with your center pose.

Keys: `c` realign, `[` `]` horizontal gain, `-` `=` vertical gain, `q` quit.

### Shooting test

```bash
python real.py      # head aim shooting test
python try.py       # 60 second timed version
```

Goal to aim: move your head. Auto-fire triggers when the aim point is on a target.

### Structure

```
legacy-python/
  app/
    calibration.py                    # Head-outline alignment
    real.py                           # Main shooting test
    try.py                            # 60 second timed test
    gaze_sim_log.csv                  # Event log
  images/                             # Target images
  models/
    head_model.pkl                    # Saved center pose (created by calibration.py)
    shape_predictor_68_face_landmarks.dat
  sound/                              # Sound effects
```

## Contact

**Developer:** Abhishek Pandey
**Email:** [Mail](mailto:betterpandey@gmail.com)
