"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GazeTracker, type GazeSample } from "@/lib/gaze/tracker";
import { checkAlignment } from "@/lib/gaze/features";
import { fitHeadModel, poseFromFeatures, type HeadModel, type HeadPose } from "@/lib/gaze/headModel";
import { saveCalibration } from "@/lib/gaze/storage";
import { GazeAim } from "@/lib/gaze/runtime";
import { useStore } from "@/lib/store/useStore";
import { useHydrated } from "@/lib/store/useHydrated";

type Step = "intro" | "face" | "aimtest" | "done";

const HOLD_MS = 1500;

function sleep(ms: number) {
  return new Promise<void>((r) => window.setTimeout(r, ms));
}

function dotPos(i: number, elapsed: number, w: number, h: number) {
  if (i === 0) {
    const a = elapsed * 1.5;
    return { x: w * 0.5 + Math.cos(a) * w * 0.16, y: h * 0.5 + Math.sin(a) * w * 0.1 };
  }
  if (i === 1) {
    const k = (elapsed % 2.4) / 2.4;
    const tri = k < 0.5 ? k * 2 : 2 - k * 2;
    return { x: w * (0.24 + 0.52 * tri), y: h * 0.3 };
  }
  return { x: w * 0.5 + Math.sin(elapsed * 2.0) * w * 0.14, y: h * 0.68 + Math.cos(elapsed * 1.6) * h * 0.1 };
}

export default function CalibrationPage() {
  const router = useRouter();
  const hydrated = useHydrated();
  const [returnTo, setReturnTo] = useState("/play");
  const [step, setStep] = useState<Step>("intro");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState<GazeSample | null>(null);
  const [hidePreview, setHidePreview] = useState(false);
  const [alignProgress, setAlignProgress] = useState(0);
  const [model, setModel] = useState<HeadModel | null>(null);

  const [aimDot, setAimDot] = useState<{ x: number; y: number } | null>(null);
  const [aimPos, setAimPos] = useState<{ x: number; y: number; valid: boolean } | null>(null);
  const [aimTest, setAimTest] = useState<{ index: number; errors: number[]; done: boolean }>({ index: 0, errors: [], done: false });

  const videoRef = useRef<HTMLVideoElement>(null);
  const aimVideoRef = useRef<HTMLVideoElement>(null);
  const trackerRef = useRef<GazeTracker | null>(null);
  const aimRef = useRef<GazeAim | null>(null);
  const latestRef = useRef<GazeSample | null>(null);
  const alignRef = useRef<{ samples: HeadPose[]; start: number; done: boolean }>({ samples: [], start: 0, done: false });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("return");
    if (q && q.startsWith("/play")) setReturnTo(q);
  }, []);

  // Stop all camera use when leaving the page.
  useEffect(() => {
    return () => {
      trackerRef.current?.stop();
      aimRef.current?.stop();
      trackerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (step === "face") {
      setHidePreview(false);
      setAlignProgress(0);
      alignRef.current = { samples: [], start: 0, done: false };
    }
  }, [step]);

  // ----------------------------------------------------------- camera start
  useEffect(() => {
    if (step !== "face" || !starting) return;
    const tracker = trackerRef.current ?? new GazeTracker();
    trackerRef.current = tracker;
    tracker.setListener((s) => {
      latestRef.current = s;
      setSample(s);

      // Head-outline alignment: hold inside the outline, then save the center pose.
      const run = alignRef.current;
      if (run.done) return;
      if (!s.faceFeatures) {
        run.samples = [];
        run.start = 0;
        setAlignProgress(0);
        return;
      }
      const al = checkAlignment(s.faceFeatures);
      if (!al.aligned) {
        run.samples = [];
        run.start = 0;
        setAlignProgress(0);
        return;
      }
      const now = performance.now();
      if (!run.start) run.start = now;
      run.samples.push(poseFromFeatures(s.faceFeatures));
      const frac = Math.min((now - run.start) / HOLD_MS, 1);
      setAlignProgress(frac);
      if (frac >= 1) {
        run.done = true;
        const fitted = fitHeadModel(run.samples, window.innerWidth, window.innerHeight);
        saveCalibration(fitted);
        setModel(fitted);
        setStep("aimtest");
      }
    });
    let cancelled = false;
    (async () => {
      try {
        if (!videoRef.current) throw new Error("Video element is missing.");
        if (!tracker.isRunning) await tracker.start(videoRef.current);
        if (cancelled) return;
        setStarting(false);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        let hint = msg;
        if (/permission|denied|notallowed/i.test(msg)) hint = "Camera permission was denied. Allow the camera in your browser, then try again.";
        else if (/notfound|devicesnotfound|no camera/i.test(msg)) hint = "No camera was found. You can still play with mouse aim.";
        else if (/notreadable|track/i.test(msg)) hint = "The camera is busy in another app. Close that app, then try again.";
        setError(hint);
        setStep("intro");
        setStarting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step, starting]);

  const startCamera = useCallback(async () => {
    setError(null);
    setStarting(true);
    setStep("face");
  }, []);

  const useMouseAim = useCallback(() => {
    useStore.getState().setSetting("aimSource", "mouse");
    router.push(returnTo);
  }, [router, returnTo]);

  const realign = useCallback(() => {
    setModel(null);
    setError(null);
    setStarting(true);
    setStep("face");
  }, []);

  // ---------------------------------------------------------------- aim test
  useEffect(() => {
    if (step !== "aimtest" || !model) return;
    let cancelled = false;
    setAimTest({ index: 0, errors: [], done: false });
    setAimDot(dotPos(0, 0, window.innerWidth, window.innerHeight));
    setAimPos(null);

    trackerRef.current?.stop();
    const gaze = new GazeAim(model, useStore.getState().settings.smoothing);
    aimRef.current = gaze;
    if (aimVideoRef.current) {
      gaze.start(aimVideoRef.current).catch((err) => {
        console.warn("Aim test camera failed", err);
      });
    }

    let idx = 0;
    let start = performance.now();
    let sum = 0;
    let count = 0;
    const errors: number[] = [];

    const timer = window.setInterval(() => {
      if (cancelled) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const el = (performance.now() - start) / 1000;
      const d = dotPos(idx, el, w, h);
      setAimDot(d);
      const a = gaze.getAim();
      setAimPos({ x: a.x, y: a.y, valid: a.valid });
      if (a.valid) {
        sum += Math.hypot(a.x - d.x, a.y - d.y);
        count++;
      }
      if (el >= 4) {
        errors.push(count > 0 ? sum / count : 0);
        idx++;
        sum = 0;
        count = 0;
        start = performance.now();
        if (idx >= 3) {
          window.clearInterval(timer);
          gaze.stop();
          aimRef.current = null;
          setAimTest({ index: 3, errors: [...errors], done: true });
        } else {
          setAimTest({ index: idx, errors: [...errors], done: false });
        }
      }
    }, 33);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [step, model]);

  const finishCalibration = useCallback(() => {
    useStore.getState().setSetting("aimSource", "gaze");
    trackerRef.current?.stop();
    aimRef.current?.stop();
    setStep("done");
  }, []);

  const skipAimTest = useCallback(() => {
    trackerRef.current?.stop();
    aimRef.current?.stop();
    aimRef.current = null;
    finishCalibration();
  }, [finishCalibration]);

  const savedAimSource = useStore((s) => s.settings.aimSource);
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;

  const align = sample?.faceFeatures ? checkAlignment(sample.faceFeatures) : null;
  const aligned = !!align?.aligned;
  const alignReason = align?.reason ?? (sample?.reason ?? "Waiting for camera frames…");

  return (
    <div className="calib" data-step={step}>
      {/* hidden video for the aim test */}
      <video
        ref={aimVideoRef}
        playsInline
        muted
        style={{ position: "fixed", left: -9999, top: -9999, width: 320, height: 240 }}
      />

      {/* aim test overlay: target dot + head aim dot */}
      {step === "aimtest" && aimDot && !aimTest.done && (
        <>
          <div className="calib-point" style={{ left: aimDot.x, top: aimDot.y, borderColor: "var(--yellow)", pointerEvents: "none" }} />
          {aimPos && (
            <div
              className="calib-aim-dot"
              style={{ left: aimPos.x, top: aimPos.y, borderColor: aimPos.valid ? "var(--green)" : "var(--red)", opacity: aimPos.valid ? 1 : 0.45 }}
            />
          )}
          <div
            style={{
              position: "fixed",
              top: 16,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 72,
              textAlign: "center",
              background: "rgba(6,11,24,0.85)",
              border: "1px solid var(--line)",
              borderRadius: 10,
              padding: "8px 18px",
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              letterSpacing: "0.1em",
            }}
          >
            AIM TEST {aimTest.index + 1} / 3 · KEEP THE GREEN RING ON THE YELLOW DOT
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              The green ring shows where your head points. Move your head in any direction.
            </div>
            <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={skipAimTest}>
              Skip Aim Test
            </button>
          </div>
        </>
      )}

      <div className={`calib-wrap ${step === "aimtest" && !aimTest.done ? "away" : ""}`}>
        {step === "intro" && (
          <div className="panel" style={{ maxWidth: 720, margin: "6vh auto 0" }}>
            <div className="eyebrow">Head calibration</div>
            <h1 style={{ fontSize: "clamp(28px, 4.4vw, 44px)", marginBottom: 12 }}>Place your head in the outline once.</h1>
            <p className="muted" style={{ marginBottom: 14 }}>
              There is no dot routine. Put your head inside the outline in the camera preview and hold still for 1.5 seconds.
              GazeStrike saves your center pose. After that, any head movement moves the aim.
            </p>
            <ul className="muted" style={{ paddingLeft: 18, marginBottom: 16 }}>
              <li>Move your head to aim: turn, nod, tilt, shift or lean a little.</li>
              <li>Sit about 60 cm from the screen. Use even light on your face.</li>
              <li>The model is saved in this browser only. Video is processed on this device.</li>
            </ul>

            {!hydrated ? (
              <p className="mono muted">Loading…</p>
            ) : (
              <>
                {error && (
                  <div className="panel-flat" style={{ borderColor: "rgba(255,59,92,0.5)", color: "#ffb5c2", marginBottom: 14 }}>
                    {error}
                  </div>
                )}
                <div className="overlay-actions" style={{ marginTop: 6 }}>
                  <button className="btn btn-primary" onClick={() => void startCamera()} disabled={starting}>
                    {starting ? "Starting camera…" : "Enable Camera & Start"}
                  </button>
                  <button className="btn btn-ghost" onClick={useMouseAim}>
                    Skip — Use Mouse Aim
                  </button>
                  <Link href={returnTo} className="btn btn-ghost">
                    Back
                  </Link>
                </div>
                <p className="mono muted" style={{ fontSize: 11, marginTop: 16 }}>
                  Saved model: none · Current aim source: {savedAimSource === "gaze" ? "head tracking" : "mouse"}
                </p>
              </>
            )}
          </div>
        )}

        {step === "face" && (
          <div className="stack" style={{ maxWidth: 820, margin: "4vh auto 0" }}>
            <div className="row-between">
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>
                  Step 1 of 3 · Head outline
                </div>
                <h2>Place your head in the outline</h2>
              </div>
              <Link href={returnTo} className="btn btn-ghost btn-sm">
                Exit
              </Link>
            </div>
            <div className="panel">
              <div className="row wrap" style={{ alignItems: "flex-start", gap: 22 }}>
                <div className={`cam-frame ${hidePreview ? "hidden-preview" : ""} ${step !== "face" ? "cam-off" : ""}`}>
                  <video ref={videoRef} playsInline muted />
                  <div className={`cam-hud ${aligned ? "ok" : sample && sample.face ? "warn" : "bad"}`} />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
                  >
                    <ellipse
                      cx="50"
                      cy="50"
                      rx="16"
                      ry="26"
                      fill="none"
                      stroke={aligned ? "#3dffa2" : "#ffd166"}
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line x1="41" y1="46" x2="59" y2="46" stroke={aligned ? "#3dffa2" : "#ffd166"} strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    <line x1="50" y1="46" x2="50" y2="59" stroke={aligned ? "#3dffa2" : "#ffd166"} strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <div className="cam-caption">CAMERA LIVE · PROCESSED ON DEVICE</div>
                </div>
                <div className="stack" style={{ flex: 1, minWidth: 240, gap: 12 }}>
                  <div className="row-between">
                    <span className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>
                      HEAD OUTLINE
                    </span>
                    <span className="mono" style={{ fontSize: 13, color: aligned ? "var(--green)" : "var(--yellow)" }}>
                      {sample ? `${Math.round(sample.confidence * 100)}%` : "—"}
                    </span>
                  </div>
                  <div className="meter green">
                    <i style={{ width: `${Math.round(alignProgress * 100)}%` }} />
                  </div>
                  <div className="mono" style={{ fontSize: 13, color: aligned ? "var(--green)" : "var(--yellow)" }}>
                    {aligned ? `Hold still… ${Math.round(alignProgress * 100)}%` : alignReason}
                  </div>
                  <div className="mono muted" style={{ fontSize: 11 }}>
                    {sample ? `${sample.fps.toFixed(1)} updates/sec` : ""}
                  </div>
                  <label className="row mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                    <input type="checkbox" checked={hidePreview} onChange={(e) => setHidePreview(e.target.checked)} />
                    Hide preview (privacy)
                  </label>
                  <p className="muted" style={{ fontSize: 14 }}>
                    Fit your head inside the outline. Keep your head level and look at the screen. Hold still for 1.5 seconds to save the center pose.
                  </p>
                </div>
              </div>
              <div className="overlay-actions">
                <button className="btn btn-ghost" onClick={useMouseAim}>
                  Skip — Use Mouse Aim
                </button>
              </div>
              {error && (
                <p className="mono" style={{ color: "var(--red)", marginTop: 12 }}>
                  {error}
                </p>
              )}
            </div>
          </div>
        )}

        {step === "aimtest" && (
          <div className="panel" style={{ maxWidth: 720, margin: "8vh auto 0" }}>
            <div className="eyebrow">Step 2 of 3 · Aim test</div>
            <h2 style={{ marginBottom: 12 }}>{aimTest.done ? "Aim test complete" : "Aim test"}</h2>
            {aimTest.done ? (
              <>
                <p className="muted" style={{ marginBottom: 12 }}>
                  Your head aim followed three moving dots. Average error per dot:
                </p>
                <div className="grid grid-3" style={{ gap: 12 }}>
                  {aimTest.errors.map((e, i) => (
                    <div className="panel-flat" key={i}>
                      <div className="mono muted" style={{ fontSize: 10 }}>
                        DOT {i + 1}
                      </div>
                      <div style={{ fontFamily: "var(--font-display)", fontSize: 28, color: e < 80 * (w / 1920) ? "var(--green)" : e < 160 * (w / 1920) ? "var(--yellow)" : "var(--red)" }}>
                        {Math.round(e)} px
                      </div>
                    </div>
                  ))}
                </div>
                <p className="muted" style={{ marginTop: 14 }}>
                  Head aim is ready. You can now lock targets by moving your head. Audio cues and the HUD text show every lock state.
                </p>
                <div className="overlay-actions">
                  <button className="btn btn-primary" onClick={finishCalibration}>
                    Finish & Use Head Aim
                  </button>
                  <button className="btn btn-ghost" onClick={useMouseAim}>
                    Use Mouse Aim Instead
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">Move your head to move the green ring onto the yellow dot.</p>
            )}
          </div>
        )}

        {step === "done" && (
          <div className="panel" style={{ maxWidth: 640, margin: "10vh auto 0", textAlign: "center" }}>
            <div className="eyebrow">Calibration saved</div>
            <h2 style={{ marginBottom: 10 }}>Ready to fly with your head.</h2>
            <p className="muted" style={{ marginBottom: 16 }}>
              Your center pose is saved on this device. Aim source is now set to <b style={{ color: "var(--cyan)" }}>head tracking</b>. Turn, nod, tilt, shift or lean your head to move the reticle. Keep the reticle inside the yellow brackets until the ring closes.
            </p>
            <div className="overlay-actions" style={{ justifyContent: "center" }}>
              <button className="btn btn-primary" onClick={() => router.push(returnTo)}>
                Continue
              </button>
              <button className="btn btn-ghost" onClick={realign}>
                Realign Head
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  useStore.getState().setSetting("aimSource", "mouse");
                  router.push(returnTo);
                }}
              >
                Use Mouse Aim
              </button>
              <Link href="/" className="btn btn-ghost">
                Home
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
