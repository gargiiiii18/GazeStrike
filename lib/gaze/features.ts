// Extract 3D head-aim features from MediaPipe Face Landmarker landmarks (478 points).
// The player aims by moving the head: turn, nod, tilt, shift and lean.
// All offsets are relative to the face (eye midpoint, eye span), so camera
// distance and face size do not change the aim.

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface FaceFeatures {
  /** raw head vector: [yaw, pitch, posX, posY, roll, span] */
  features: number[];
  /** nose offset from the eye midpoint / eye span: head turn left/right */
  yaw: number;
  /** nose vertical offset from the eye midpoint / eye span: head nod up/down */
  pitch: number;
  /** nose x in the aspect-corrected camera frame (head shift) */
  posX: number;
  /** nose y in the aspect-corrected camera frame (head shift) */
  posY: number;
  /** head roll in radians */
  roll: number;
  /** distance between outer eye corners in aspect-corrected frame units */
  faceSpan: number;
  /** eye aspect ratio: openness of both eyes */
  ear: number;
}

const VIDEO_ASPECT = 4 / 3; // webcam frames are requested as 640x480

const LEFT_OUTER = 33;
const RIGHT_OUTER = 263;
const LEFT_TOP = 159;
const LEFT_BOTTOM = 145;
const RIGHT_TOP = 386;
const RIGHT_BOTTOM = 374;
const NOSE_TIP = 1;

/** Head outline guide, as fractions of the camera frame. Same as calibration.py. */
export const HEAD_OUTLINE = {
  halfW: 0.16,
  halfH: 0.26,
  maxRoll: 0.2,
  minSpanFrac: 0.4,
  maxSpanFrac: 0.8,
  centerTol: 0.35,
} as const;

export function extractFaceFeatures(landmarks: Landmark[]): FaceFeatures | null {
  if (!landmarks || landmarks.length < 478) return null;
  const lo = landmarks[LEFT_OUTER];
  const ro = landmarks[RIGHT_OUTER];
  const nose = landmarks[NOSE_TIP];
  if (!lo || !ro || !nose) return null;

  const lx = lo.x * VIDEO_ASPECT;
  const rx = ro.x * VIDEO_ASPECT;
  const span = Math.hypot(rx - lx, ro.y - lo.y);
  if (span < 0.03) return null;

  const midX = (lx + rx) / 2;
  const midY = (lo.y + ro.y) / 2;
  const noseX = nose.x * VIDEO_ASPECT;
  const noseY = nose.y;
  const roll = Math.atan2(ro.y - lo.y, rx - lx);

  const yaw = (noseX - midX) / span;
  const pitch = (noseY - midY) / span;

  const lt = landmarks[LEFT_TOP];
  const lb = landmarks[LEFT_BOTTOM];
  const rt = landmarks[RIGHT_TOP];
  const rb = landmarks[RIGHT_BOTTOM];
  const ear = lt && lb && rt && rb ? Math.abs((lb.y - lt.y + rb.y - rt.y) / (2 * span)) : 0.3;

  return {
    features: [yaw, pitch, noseX, noseY, roll, span],
    yaw,
    pitch,
    posX: noseX,
    posY: noseY,
    roll,
    faceSpan: span,
    ear,
  };
}

export interface AlignmentResult {
  aligned: boolean;
  reason: string;
}

/** Check that the head sits inside the outline guide. */
export function checkAlignment(f: FaceFeatures): AlignmentResult {
  if (Math.abs(f.roll) > HEAD_OUTLINE.maxRoll) {
    return { aligned: false, reason: "Keep your head level" };
  }
  const outlineW = HEAD_OUTLINE.halfW * 2 * VIDEO_ASPECT;
  if (f.faceSpan < outlineW * HEAD_OUTLINE.minSpanFrac) {
    return { aligned: false, reason: "Move closer to the camera" };
  }
  if (f.faceSpan > outlineW * HEAD_OUTLINE.maxSpanFrac) {
    return { aligned: false, reason: "Move back from the camera" };
  }
  const cx = 0.5 * VIDEO_ASPECT;
  const rx = HEAD_OUTLINE.halfW * VIDEO_ASPECT;
  const ry = HEAD_OUTLINE.halfH;
  if (Math.abs(f.posX - cx) > rx * HEAD_OUTLINE.centerTol || Math.abs(f.posY - 0.5) > ry * HEAD_OUTLINE.centerTol) {
    return { aligned: false, reason: "Center your head in the outline" };
  }
  return { aligned: true, reason: "Hold still" };
}

export interface QualityResult {
  confidence: number;
  reason: string;
  ok: boolean;
  blink: boolean;
}

/** Turn geometry into a 0..1 confidence and a short fix hint. */
export function evaluateQuality(f: FaceFeatures): QualityResult {
  if (f.faceSpan < 0.09) {
    return { confidence: 0.15, reason: "Move closer to the camera", ok: false, blink: false };
  }
  if (f.faceSpan > 0.62) {
    return { confidence: 0.2, reason: "Move back from the camera", ok: false, blink: false };
  }
  if (Math.abs(f.roll) > 0.6) {
    return { confidence: 0.25, reason: "Keep your head level — face the screen", ok: false, blink: false };
  }
  if (Math.abs(f.yaw) > 1.2) {
    return { confidence: 0.25, reason: "Head turned too far — move back to center", ok: false, blink: false };
  }
  if (f.pitch < 0.2 || f.pitch > 1.6) {
    return { confidence: 0.3, reason: "Head out of range — move back to center", ok: false, blink: false };
  }
  let conf = 0.96;
  conf -= Math.abs(f.yaw) * 0.12;
  conf -= Math.abs(f.roll) * 0.25;
  conf -= Math.max(0, 0.2 - f.faceSpan) * 0.8;
  conf -= Math.max(0, f.faceSpan - 0.45) * 0.6;
  conf = Math.max(0.5, Math.min(0.98, conf));
  return { confidence: conf, reason: "Tracking", ok: conf >= 0.5, blink: false };
}
