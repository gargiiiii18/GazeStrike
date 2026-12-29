// 3D head-movement aim model.
// One center pose is captured inside the head outline. Every head movement
// (turn, nod, tilt, shift, lean) moves the aim, so any movement can point and shoot.

import type { FaceFeatures } from "./features";

export interface HeadPose {
  yaw: number;
  pitch: number;
  posX: number;
  posY: number;
  roll: number;
  span: number;
}

export interface HeadModel {
  version: 3;
  type: "head3d";
  center: HeadPose;
  screenW: number;
  screenH: number;
  createdAt: string;
  quality: { grade: "Good" };
}

export const MODEL_VERSION = 3;
export const MODEL_TYPE = "head3d";

/**
 * Aim channels. "full" is the movement that reaches the screen edge for that
 * channel alone. "weight" splits the two aim axes; weights on one axis sum to 1.
 */
export const AIM_CHANNELS = {
  horizontal: {
    turn: { full: 0.16, weight: 0.6 },
    shift: { full: 0.35, weight: 0.25 },
    roll: { full: 0.35, weight: 0.15 },
  },
  vertical: {
    nod: { full: 0.14, weight: 0.6 },
    shift: { full: 0.35, weight: 0.25 },
    depth: { full: 0.15, weight: 0.15 },
  },
} as const;

export function poseFromFeatures(f: FaceFeatures): HeadPose {
  return {
    yaw: f.yaw,
    pitch: f.pitch,
    posX: f.posX,
    posY: f.posY,
    roll: f.roll,
    span: f.faceSpan,
  };
}

/** Average the held alignment samples into one center pose model. */
export function fitHeadModel(poses: HeadPose[], screenW: number, screenH: number): HeadModel {
  const n = Math.max(1, poses.length);
  const avg = (key: keyof HeadPose) => poses.reduce((s, p) => s + p[key], 0) / n;
  return {
    version: MODEL_VERSION,
    type: MODEL_TYPE,
    center: {
      yaw: avg("yaw"),
      pitch: avg("pitch"),
      posX: avg("posX"),
      posY: avg("posY"),
      roll: avg("roll"),
      span: avg("span"),
    },
    screenW,
    screenH,
    createdAt: new Date().toISOString(),
    quality: { grade: "Good" },
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Map live head features to a normalized screen point (0..1, 0..1).
 * The camera image is not mirrored, so horizontal motion is negated to match
 * the player's left/right.
 */
export function predictHeadAim(f: FaceFeatures, model: HeadModel): { x: number; y: number } {
  const c = model.center;
  const span = f.faceSpan > 0.001 ? f.faceSpan : c.span;
  const shiftX = (f.posX - c.posX) / span;
  const shiftY = (f.posY - c.posY) / span;
  const depth = c.span > 0.001 ? (f.faceSpan - c.span) / c.span : 0;

  const h = AIM_CHANNELS.horizontal;
  const v = AIM_CHANNELS.vertical;

  const ax =
    (h.turn.weight * (f.yaw - c.yaw)) / h.turn.full +
    (h.shift.weight * shiftX) / h.shift.full +
    (h.roll.weight * (f.roll - c.roll)) / h.roll.full;

  const ay =
    (v.nod.weight * (f.pitch - c.pitch)) / v.nod.full +
    (v.shift.weight * shiftY) / v.shift.full +
    (v.depth.weight * depth) / v.depth.full;

  return {
    x: clamp01(0.5 - ax * 0.5),
    y: clamp01(0.5 + ay * 0.5),
  };
}
