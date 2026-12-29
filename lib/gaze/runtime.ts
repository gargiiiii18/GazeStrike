"use client";

import { OneEuroFilter, smoothingParams } from "./oneEuro";
import { predictHeadAim, type HeadModel } from "./headModel";
import { GazeTracker, type GazeSample } from "./tracker";
import type { Smoothing } from "@/lib/engine/types";

export interface AimReading {
  x: number;
  y: number;
  valid: boolean;
  confidence: number;
  reason: string;
  /** true when the aim comes from live head tracking */
  gaze: boolean;
  fps: number;
}

/**
 * Turns a saved head model + live camera samples into a stable screen point.
 * One Euro filter on X and Y, outlier rejection and confidence gating.
 */
export class GazeAim {
  readonly tracker = new GazeTracker();
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;
  private model: HeadModel;
  private reading: AimReading = {
    x: 0,
    y: 0,
    valid: false,
    confidence: 0,
    reason: "Starting camera",
    gaze: true,
    fps: 0,
  };
  private lastAccepted: { x: number; y: number; t: number } | null = null;

  constructor(model: HeadModel, smoothing: Smoothing) {
    this.model = model;
    const p = smoothingParams(smoothing);
    this.fx = new OneEuroFilter(p.minCutoff, p.beta);
    this.fy = new OneEuroFilter(p.minCutoff, p.beta);
    this.tracker.setListener(this.onSample);
  }

  async start(video: HTMLVideoElement): Promise<void> {
    await this.tracker.start(video);
  }

  stop(): void {
    this.tracker.stop();
    this.tracker.setListener(null);
  }

  getAim(): AimReading {
    return this.reading;
  }

  getConfidence(): number {
    return this.reading.confidence;
  }

  private onSample = (sample: GazeSample): void => {
    const vw = typeof window !== "undefined" ? window.innerWidth : this.model.screenW;
    const vh = typeof window !== "undefined" ? window.innerHeight : this.model.screenH;

    if (!sample.ok || !sample.faceFeatures || sample.blink) {
      this.reading = {
        ...this.reading,
        valid: false,
        confidence: sample.confidence,
        reason: sample.reason,
        fps: sample.fps,
      };
      return;
    }

    const t = sample.timestamp / 1000;
    const aim = predictHeadAim(sample.faceFeatures, this.model);
    const rawX = aim.x * vw;
    const rawY = aim.y * vh;

    // Outlier rejection: drop huge single-frame jumps.
    const diag = Math.hypot(vw, vh);
    if (this.lastAccepted) {
      const jump = Math.hypot(rawX - this.lastAccepted.x, rawY - this.lastAccepted.y);
      if (jump > diag * 0.35 && t - this.lastAccepted.t < 0.5) {
        this.reading = {
          ...this.reading,
          valid: false,
          confidence: sample.confidence * 0.6,
          reason: "Head moved too fast — hold steady",
          fps: sample.fps,
        };
        return;
      }
    }
    this.lastAccepted = { x: rawX, y: rawY, t };

    const x = this.fx.filter(rawX, t);
    const y = this.fy.filter(rawY, t);
    this.reading = {
      x: Math.max(0, Math.min(vw, x)),
      y: Math.max(0, Math.min(vh, y)),
      valid: true,
      confidence: sample.confidence,
      reason: "Tracking",
      gaze: true,
      fps: sample.fps,
    };
  };
}
