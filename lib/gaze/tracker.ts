"use client";

import { evaluateQuality, extractFaceFeatures, type FaceFeatures, type Landmark } from "./features";
import { loadFaceLandmarker } from "./face";

export interface GazeSample {
  /** true when the face is present and confidence is good */
  ok: boolean;
  face: boolean;
  confidence: number;
  reason: string;
  features: number[] | null;
  faceFeatures: FaceFeatures | null;
  blink: boolean;
  timestamp: number;
  fps: number;
}

export type GazeListener = (sample: GazeSample) => void;

const PROCESS_INTERVAL_MS = 33; // ~30 Hz

/**
 * Camera + MediaPipe Face Landmarker loop.
 * All processing stays in the browser. The video stream is never uploaded.
 */
export class GazeTracker {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private running = false;
  private raf = 0;
  private lastVideoTime = -1;
  private lastProcess = 0;
  private lastFrameTime = 0;
  private fps = 0;
  private listener: GazeListener | null = null;
  private starting = false;

  setListener(listener: GazeListener | null): void {
    this.listener = listener;
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Request the camera, load the model and begin the detection loop. */
  async start(video: HTMLVideoElement): Promise<void> {
    if (this.running || this.starting) return;
    this.starting = true;
    try {
      this.video = video;
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser does not support camera access.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user", frameRate: { ideal: 30 } },
        audio: false,
      });
      this.stream = stream;
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      await loadFaceLandmarker();
      this.running = true;
      this.lastVideoTime = -1;
      this.lastProcess = 0;
      this.lastFrameTime = 0;
      this.raf = requestAnimationFrame(this.loop);
    } finally {
      this.starting = false;
    }
  }

  /** Stop the camera immediately. The model stays loaded for the next start. */
  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      try {
        this.video.srcObject = null;
      } catch {
        // ignore
      }
    }
  }

  private loop = async (now: number): Promise<void> => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const video = this.video;
    if (!video || video.readyState < 2) return;
    if (now - this.lastProcess < PROCESS_INTERVAL_MS) return;
    this.lastProcess = now;

    const ts = performance.now();
    let sample: GazeSample;
    try {
      const landmarker = await loadFaceLandmarker();
      if (!this.running) return;
      if (video.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = video.currentTime;
      const result = landmarker.detectForVideo(video, ts);
      const face = result.faceLandmarks?.[0] as Landmark[] | undefined;

      if (!face) {
        sample = {
          ok: false,
          face: false,
          confidence: 0,
          reason: "Face not found",
          features: null,
          faceFeatures: null,
          blink: false,
          timestamp: ts,
          fps: this.fps,
        };
      } else {
        const ff = extractFaceFeatures(face);
        if (!ff) {
          sample = {
            ok: false,
            face: true,
            confidence: 0.2,
            reason: "Hold still — face not clear",
            features: null,
            faceFeatures: null,
            blink: false,
            timestamp: ts,
            fps: this.fps,
          };
        } else {
          const q = evaluateQuality(ff);
          sample = {
            ok: q.ok,
            face: true,
            confidence: q.confidence,
            reason: q.reason,
            features: ff.features,
            faceFeatures: ff,
            blink: q.blink,
            timestamp: ts,
            fps: this.fps,
          };
        }
      }
    } catch (err) {
      sample = {
        ok: false,
        face: false,
        confidence: 0,
        reason: err instanceof Error ? err.message : "Tracking error",
        features: null,
        faceFeatures: null,
        blink: false,
        timestamp: ts,
        fps: this.fps,
      };
    }

    if (this.lastFrameTime > 0) {
      const inst = 1000 / Math.max(1, ts - this.lastFrameTime);
      this.fps = this.fps === 0 ? inst : this.fps * 0.9 + inst * 0.1;
    }
    this.lastFrameTime = ts;
    sample.fps = this.fps;
    this.listener?.(sample);
  };
}
