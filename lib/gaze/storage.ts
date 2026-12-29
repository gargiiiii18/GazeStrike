import { MODEL_TYPE, MODEL_VERSION, type HeadModel } from "./headModel";

const KEY = "pilotsight-calibration-v1";

export function loadCalibration(): HeadModel | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const model = JSON.parse(raw) as HeadModel;
    if (!model || model.version !== MODEL_VERSION || model.type !== MODEL_TYPE) return null;
    const c = model.center;
    if (!c || ![c.yaw, c.pitch, c.posX, c.posY, c.roll, c.span].every((v) => typeof v === "number" && isFinite(v))) {
      return null;
    }
    return model;
  } catch {
    return null;
  }
}

export function saveCalibration(model: HeadModel): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(model));
  } catch {
    // storage full or blocked: calibration stays in memory for this session
  }
}

export function clearCalibration(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
