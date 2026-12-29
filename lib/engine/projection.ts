import { TAN_HALF_FOV } from "./content";
import type { ScreenPos, Vec3 } from "./types";

/**
 * Flat 2D projection used by the 2D fallback view (no WebGL).
 * Matches the Three.js perspective camera at the origin looking down -Z.
 */
export function projectToScreen(
  pos: Vec3,
  aspect: number,
  w: number,
  h: number,
  worldRadius: number
): ScreenPos {
  const dist = -pos.z;
  if (dist <= 0.5) {
    return { x: 0, y: 0, visible: false, radius: 0, dist };
  }
  const ndcX = pos.x / (dist * TAN_HALF_FOV * aspect);
  const ndcY = pos.y / (dist * TAN_HALF_FOV);
  const x = (ndcX * 0.5 + 0.5) * w;
  const y = (0.5 - ndcY * 0.5) * h;
  const radius = (worldRadius / dist) * (h / (2 * TAN_HALF_FOV));
  const visible = ndcX > -1.25 && ndcX < 1.25 && ndcY > -1.25 && ndcY < 1.25;
  return { x, y, visible, radius, dist };
}
