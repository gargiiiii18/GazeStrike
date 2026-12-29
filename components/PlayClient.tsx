"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CAMPAIGN, ENVS, MODES, getAircraft, getMission, rankForXp } from "@/lib/engine/content";
import { GameEngine } from "@/lib/engine/engine";
import { FlatView } from "@/lib/engine/flatView";
import type { EnvId, GameEvent, ModeId, RenderView, RunResult } from "@/lib/engine/types";
import { GazeAim } from "@/lib/gaze/runtime";
import { loadCalibration } from "@/lib/gaze/storage";
import { AudioManager } from "@/lib/game/audio";
import { setSession } from "@/lib/game/session";
import { useHydrated } from "@/lib/store/useHydrated";
import { useStore } from "@/lib/store/useStore";

type UiPhase = "preflight" | "running" | "paused";

const VALID_MODES: ModeId[] = ["dogfight", "survival", "boss", "training", "campaign"];

export default function PlayClient() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();

  const rawMode = params.get("mode") ?? "dogfight";
  const mode: ModeId = (VALID_MODES as string[]).includes(rawMode) ? (rawMode as ModeId) : "dogfight";
  const missionId = mode === "campaign" ? getMission(params.get("mission") ?? "m1")?.id ?? "m1" : undefined;
  const envParam = params.get("env");
  const envId = envParam && ENVS[envParam] ? (envParam as keyof typeof ENVS) : undefined;

  const modeDef = MODES.find((m) => m.id === mode) ?? MODES[0];
  const mission = mode === "campaign" ? getMission(missionId ?? "m1") : undefined;
  const title = mission ? mission.name : modeDef.name;
  const brief = mission ? mission.brief : modeDef.description;
  const objective = mission ? mission.objective : modeDef.objective;

  const [ui, setUi] = useState<UiPhase>("preflight");
  const [aimChoice, setAimChoice] = useState<"gaze" | "mouse">("mouse");
  const [hasCalibration, setHasCalibration] = useState(false);
  const [calibGrade, setCalibGrade] = useState<string>("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [newBest, setNewBest] = useState(false);
  const [unlockedMission, setUnlockedMission] = useState<string | null>(null);
  const [showOver, setShowOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const threeCanvasRef = useRef<HTMLCanvasElement>(null);
  const phaserParentRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const viewRef = useRef<RenderView | null>(null);
  const gameRef = useRef<{ destroy: (removeCanvas: boolean) => void } | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const gazeRef = useRef<GazeAim | null>(null);
  const aimRef = useRef<"gaze" | "mouse">("mouse");
  const feedRaf = useRef(0);
  const overTimer = useRef<number | null>(null);
  const startedRef = useRef(false);

  // Calibration info (client only)
  useEffect(() => {
    const model = loadCalibration();
    setHasCalibration(!!model);
    setCalibGrade(model?.quality.grade ?? "");
    const aimSource = useStore.getState().settings.aimSource;
    setAimChoice(model && aimSource === "gaze" ? "gaze" : "mouse");
  }, []);

  const missionQuery = mode === "campaign" && missionId ? `&mission=${missionId}` : "";
  const selfUrl = `/play?mode=${mode}${missionQuery}${envId ? `&env=${envId}` : ""}`;
  const calibrateHref = `/calibration?return=${encodeURIComponent(selfUrl)}`;

  const nextMission = useMemo(() => {
    if (mode !== "campaign" || !missionId) return null;
    if (!result || result.outcome !== "victory") return null;
    const idx = CAMPAIGN.findIndex((m) => m.id === missionId);
    return CAMPAIGN[idx + 1] ?? null;
  }, [mode, missionId, result]);

  const handleEvent = useCallback((e: GameEvent) => {
    const a = audioRef.current;
    if (!a) return;
    switch (e.type) {
      case "fire":
        if (e.player) a.play("fire");
        break;
      case "hit":
        a.play("hit");
        break;
      case "explosion":
        a.play("explosion");
        break;
      case "lock":
        a.play("lock");
        break;
      case "lockLost":
        a.play("lockLost");
        break;
      case "hullHit":
        a.play("hullHit");
        break;
      case "wave":
        a.play("wave");
        break;
      case "warning":
        a.play("warning");
        break;
      default:
        break;
    }
  }, []);

  const handleEnd = useCallback((r: RunResult) => {
    const summary = useStore.getState().saveRun(r);
    setResult(r);
    setNewBest(summary.newBest);
    setUnlockedMission(summary.unlockedMission);
    if (overTimer.current) window.clearTimeout(overTimer.current);
    overTimer.current = window.setTimeout(() => setShowOver(true), 1400);
  }, []);

  const teardown = useCallback(() => {
    cancelAnimationFrame(feedRaf.current);
    feedRaf.current = 0;
    if (overTimer.current) {
      window.clearTimeout(overTimer.current);
      overTimer.current = null;
    }
    if (gazeRef.current) {
      gazeRef.current.stop();
      gazeRef.current = null;
    }
    if (gameRef.current) {
      try {
        gameRef.current.destroy(true);
      } catch {
        // ignore destroy errors on a partially booted game
      }
      gameRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.dispose();
      audioRef.current = null;
    }
    if (viewRef.current) {
      try {
        viewRef.current.dispose();
      } catch {
        // ignore
      }
      viewRef.current = null;
    }
    setSession(null);
    engineRef.current = null;
  }, []);

  const startGame = useCallback(
    async (choice: "gaze" | "mouse") => {
      if (startedRef.current) return;
      startedRef.current = true;
      setBusy(true);
      setToast(null);
      setShowOver(false);
      setResult(null);
      setNewBest(false);
      setUnlockedMission(null);

      const settings = useStore.getState().settings;
      const aircraft = getAircraft(settings.aircraftId);
      aimRef.current = choice;

      const engine = new GameEngine({
        mode,
        missionId,
env: envId as EnvId | undefined,
        settings: {
          aircraftId: aircraft.id,
          autoFire: settings.autoFire,
          retentionMs: aircraft.retentionMs,
          quality: settings.quality,
          swayAllowed: settings.cameraSway && !settings.reducedMotion,
          difficulty: 1,
        },
        screenW: window.innerWidth,
        screenH: window.innerHeight,
        onEvent: handleEvent,
        onEnd: handleEnd,
      });
      engineRef.current = engine;

      // ---- 3D view or 2D fallback
      let view: RenderView;
      try {
        const mod = await import("@/lib/three/ThreeView");
        const canvas = threeCanvasRef.current;
        const glOk = !!canvas && mod.webglAvailable() && !!canvas.getContext("webgl2");
        if (glOk && canvas) {
          view = new mod.ThreeView(canvas, engine.state, settings.quality);
        } else {
          view = new FlatView();
        }
      } catch (err) {
        console.warn("PilotSight: WebGL view failed, using 2D fallback.", err);
        view = new FlatView();
      }
      viewRef.current = view;

      // ---- audio (starts after the LAUNCH click = user gesture)
      const audio = new AudioManager(settings.sound, settings.volume);
      audioRef.current = audio;
      audio.init().then(() => {
        if (audioRef.current === audio && useStore.getState().settings.sound) audio.startMusic();
      });

      // ---- gaze aim: start the camera in parallel with Phaser boot
      if (choice === "gaze") {
        const model = loadCalibration();
        const video = videoRef.current;
        if (model && video) {
          const gaze = new GazeAim(model, settings.smoothing);
          gazeRef.current = gaze;
          gaze
            .start(video)
            .catch((err) => {
              console.warn("PilotSight: gaze start failed, switching to mouse aim.", err);
              aimRef.current = "mouse";
              setToast("Camera or gaze model failed to start. Switched to mouse aim.");
              if (engineRef.current) engineRef.current.setAim(window.innerWidth / 2, window.innerHeight / 2, true, 1, "", "mouse");
            });
        } else {
          aimRef.current = "mouse";
          setToast("No calibration found. Switched to mouse aim.");
          engine.setAim(window.innerWidth / 2, window.innerHeight / 2, true, 1, "", "mouse");
        }
      } else {
        engine.setAim(window.innerWidth / 2, window.innerHeight / 2, true, 1, "", "mouse");
      }

      // ---- Phaser boot (one loop, Canvas renderer, transparent canvas above WebGL)
      try {
        const Phaser = await import("phaser");
        const [{ PlayScene }, { HudScene }] = await Promise.all([
          import("@/lib/game/scenes/PlayScene"),
          import("@/lib/game/scenes/HudScene"),
        ]);
        if (!phaserParentRef.current) throw new Error("Phaser container is missing");

        setSession({
          engine,
          view,
          colorblind: settings.colorblind,
          autoFire: settings.autoFire,
          onPause: () => {
            const e = engineRef.current;
            if (!e || e.state.phase !== "playing") return;
            e.pause();
            setUi("paused");
          },
        });

        const game = new Phaser.Game({
          type: Phaser.CANVAS,
          parent: phaserParentRef.current,
          transparent: true,
          backgroundColor: "rgba(0,0,0,0)",
          scale: {
            mode: Phaser.Scale.RESIZE,
            width: window.innerWidth,
            height: window.innerHeight,
            autoCenter: Phaser.Scale.NO_CENTER,
          },
          render: { antialias: true, transparent: true, clearBeforeRender: true },
          banner: false,
          audio: { noAudio: true },
          scene: [PlayScene, HudScene],
        });
        gameRef.current = game;
      } catch (err) {
        console.error("PilotSight: Phaser failed to start.", err);
        startedRef.current = false;
        setBusy(false);
        setToast("The game engine failed to start. Please reload and try again.");
        return;
      }

      // ---- feed gaze aim to the engine each frame (input only, not rendering)
      const feed = () => {
        feedRaf.current = requestAnimationFrame(feed);
        const g = gazeRef.current;
        const e = engineRef.current;
        if (!g || !e || aimRef.current !== "gaze") return;
        const a = g.getAim();
        e.setAim(a.x, a.y, a.valid, a.confidence, a.reason, "gaze");
      };
      feedRaf.current = requestAnimationFrame(feed);

      setUi("running");
      setBusy(false);
    },
    [mode, missionId, envId, handleEvent, handleEnd]
  );

  const pauseGame = useCallback(() => {
    const e = engineRef.current;
    if (!e || e.state.phase !== "playing") return;
    e.pause();
    setUi("paused");
  }, []);

  const resumeGame = useCallback(() => {
    engineRef.current?.resume();
    setUi("running");
  }, []);

  const restartGame = useCallback(() => {
    const choice = aimRef.current;
    startedRef.current = false;
    teardown();
    setUi("preflight");
    setResult(null);
    setShowOver(false);
    void startGame(choice);
  }, [startGame, teardown]);

  // Escape / P also pause via the Phaser scene -> session.onPause; this covers when a DOM element has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "p") {
        const eng = engineRef.current;
        if (eng && eng.state.phase === "playing") {
          e.preventDefault();
          pauseGame();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pauseGame]);

  // Hidden tab pauses the game.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && engineRef.current?.state.phase === "playing") pauseGame();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pauseGame]);

  // Mouse / touch aim feeding.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (aimRef.current !== "mouse") return;
      engineRef.current?.setAim(e.clientX, e.clientY, true, 1, "", "mouse");
    };
    const onDown = (e: PointerEvent) => {
      if (aimRef.current !== "mouse") return;
      engineRef.current?.setAim(e.clientX, e.clientY, true, 1, "", "mouse");
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, []);

  // Leaving the page cleans up everything: Phaser, Three.js, camera, audio.
  useEffect(() => {
    return () => {
      startedRef.current = false;
      teardown();
    };
  }, [teardown]);

  const xpAfter = useStore((s) => s.progress.xp);
  const rank = rankForXp(xpAfter);

  const shell = (
    <div className="play-root">
      {/* Layer 1: Three.js WebGL canvas (bottom) */}
      <canvas ref={threeCanvasRef} className="play-layer" aria-label="3D game view" />
      {/* Layer 2: Phaser Canvas renderer (transparent, on top) */}
      <div ref={phaserParentRef} className="play-layer" />
      {/* Hidden camera video for gaze inference. Never shown or uploaded. */}
      <video
        ref={videoRef}
        playsInline
        muted
        style={{ position: "absolute", width: 2, height: 2, opacity: 0, pointerEvents: "none", left: -10, top: -10 }}
      />

      {ui === "running" && (
        <div className="play-ui">
          <button className="pause-btn" aria-label="Pause game" onClick={pauseGame}>
            II
          </button>
          {(mode === "dogfight" || mode === "survival") && !showOver && (
            <button className="btn btn-ghost btn-sm end-btn" onClick={() => engineRef.current?.requestEnd()}>
              End Sortie
            </button>
          )}
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: "absolute",
            top: 110,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 45,
            background: "rgba(8,19,38,0.94)",
            border: "1px solid rgba(255,209,102,0.55)",
            color: "#ffd166",
            padding: "10px 16px",
            borderRadius: 10,
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            maxWidth: "90vw",
            textAlign: "center",
          }}
        >
          {toast}
        </div>
      )}

      {/* ------------------------------------------------------------ preflight */}
      {ui === "preflight" && !busy && (
        <div className="overlay">
          <div className="overlay-card">
            <div className="eyebrow">{mode === "campaign" ? `Campaign · Mission ${(mission?.index ?? 0) + 1} of ${CAMPAIGN.length}` : modeDef.tagline}</div>
            <h2>{title}</h2>
            <p>{brief}</p>
            <div className="kv">
              <span>Objective</span>
              <b>{objective}</b>
            </div>
            <div className="kv">
              <span>Environment</span>
              <b>{(mission ? ENVS[mission.env] : ENVS[modeDef.env]).name}</b>
            </div>
            <div className="kv">
              <span>Airframe</span>
              <b>{hydrated ? getAircraft(useStore.getState().settings.aircraftId).name : "Valkyrie MK-I"}</b>
            </div>
            <div className="kv">
              <span>Controls</span>
              <b>Head tracking fires on lock · Space / Click = Fire · Esc / P = Pause</b>
            </div>

            <div className="choice-grid">
              <button
                className="choice"
                style={aimChoice === "gaze" ? { borderColor: "var(--cyan)", boxShadow: "0 0 20px rgba(34,230,255,0.2)" } : undefined}
                disabled={!hasCalibration}
                onClick={() => setAimChoice("gaze")}
              >
                <strong>Head tracking {hasCalibration ? `· ${calibGrade}` : ""}</strong>
                <span>
                  {hasCalibration
                    ? "Your saved calibration is used. Keep your face in frame."
                    : "No calibration saved yet. Run calibration first."}
                </span>
              </button>
              <button
                className="choice"
                style={aimChoice === "mouse" ? { borderColor: "var(--cyan)", boxShadow: "0 0 20px rgba(34,230,255,0.2)" } : undefined}
                onClick={() => setAimChoice("mouse")}
              >
                <strong>Mouse aim · simulated gaze</strong>
                <span>Move the pointer to aim. Same lock system, no camera needed.</span>
              </button>
            </div>

            <div className="overlay-actions">
              <button className="btn btn-primary" onClick={() => void startGame(aimChoice)}>
                Launch
              </button>
              <Link href={calibrateHref} className="btn btn-ghost">
                {hasCalibration ? "Recalibrate Head Tracking" : "Calibrate Head Tracking"}
              </Link>
              <Link href="/missions" className="btn btn-ghost">
                Missions
              </Link>
            </div>
            <p className="mono" style={{ fontSize: 11, marginTop: 16, marginBottom: 0 }}>
              Aim source now: {aimChoice === "gaze" ? "head tracking" : "mouse"} · Camera video never leaves this device.
            </p>
          </div>
        </div>
      )}

      {ui === "preflight" && busy && (
        <div className="overlay">
          <div className="overlay-card" style={{ textAlign: "center" }}>
            <div className="eyebrow">Cockpit boot</div>
            <h2>Starting engines…</h2>
            <p>Loading the 3D view, game systems and audio.</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- pause */}
      {ui === "paused" && (
        <div className="overlay">
          <div className="overlay-card">
            <div className="eyebrow">Sortie paused</div>
            <h2>Paused</h2>
            <p>Timers, enemies and the 3D scene are frozen.</p>
            <div className="overlay-actions">
              <button className="btn btn-primary" onClick={resumeGame}>
                Resume
              </button>
              <button className="btn btn-ghost" onClick={restartGame}>
                Restart
              </button>
              <Link href={calibrateHref} className="btn btn-ghost">
                Recalibrate
              </Link>
              <Link href="/missions" className="btn btn-ghost">
                Quit to Missions
              </Link>
            </div>
            <p className="mono" style={{ fontSize: 11, marginTop: 16, marginBottom: 0 }}>
              Aim: {aimRef.current === "gaze" ? `head tracking (${calibGrade || "saved model"})` : "mouse"} · Score {engineRef.current?.state.score ?? 0}
            </p>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- game over */}
      {showOver && result && (
        <div className="overlay">
          <div className="overlay-card">
            <div className="eyebrow">{result.reason}</div>
            <h2 style={{ color: result.outcome === "victory" ? "var(--cyan)" : result.outcome === "ended" ? "var(--yellow)" : "var(--red)" }}>
              {result.title}
            </h2>
            <p style={{ marginBottom: 6 }}>
              {result.missionName ? `${result.missionName} · ` : ""}
              {result.aircraft}
            </p>
            <div className="row-between" style={{ alignItems: "flex-end", margin: "10px 0 14px" }}>
              <div>
                <div className="mono" style={{ fontSize: 11, color: "var(--muted)", letterSpacing: "0.14em" }}>
                  SCORE {newBest ? "· NEW BEST" : ""}
                </div>
                <div className="big-score" style={{ fontSize: "clamp(38px, 7vw, 64px)" }}>
                  {result.score.toLocaleString()}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="mono" style={{ fontSize: 13, color: "var(--yellow)" }}>
                  +{result.xp} XP · +{result.credits} CR
                </div>
                {result.stars > 0 && <div className="stars" style={{ fontSize: 20 }}>{"★".repeat(result.stars)}{"☆".repeat(3 - result.stars)}</div>}
              </div>
            </div>
            <div className="grid grid-4" style={{ gap: 10 }}>
              <div className="panel-flat">
                <div className="k mono muted" style={{ fontSize: 10 }}>ACCURACY</div>
                <b className="mono">{Math.round(result.accuracy)}%</b>
              </div>
              <div className="panel-flat">
                <div className="k mono muted" style={{ fontSize: 10 }}>LOCK RATE</div>
                <b className="mono">{Math.round(result.lockSuccess)}%</b>
              </div>
              <div className="panel-flat">
                <div className="k mono muted" style={{ fontSize: 10 }}>KILLS</div>
                <b className="mono">{result.kills}</b>
              </div>
              <div className="panel-flat">
                <div className="k mono muted" style={{ fontSize: 10 }}>TIME</div>
                <b className="mono">{result.time.toFixed(0)}s</b>
              </div>
            </div>
            {unlockedMission && (
              <p className="mono" style={{ color: "var(--green)", fontSize: 12, marginTop: 12, marginBottom: 0 }}>
                NEXT MISSION UNLOCKED: {getMission(unlockedMission)?.name.toUpperCase()}
              </p>
            )}
            <div className="overlay-actions">
              <Link href="/results" className="btn btn-primary">
                View Full Results
              </Link>
              <button className="btn btn-ghost" onClick={restartGame}>
                Retry
              </button>
              {nextMission && (
                <Link href={`/play?mode=campaign&mission=${nextMission.id}`} className="btn btn-orange">
                  Next Mission
                </Link>
              )}
              <Link href="/missions" className="btn btn-ghost">
                Missions
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (!hydrated) {
    return (
      <div className="play-root">
        <div className="overlay">
          <div className="overlay-card" style={{ textAlign: "center" }}>
            <div className="eyebrow">PilotSight</div>
            <h2>Loading cockpit…</h2>
          </div>
        </div>
      </div>
    );
  }

  return shell;
}
