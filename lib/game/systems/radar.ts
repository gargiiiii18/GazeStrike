import type * as Phaser from "phaser";
import { ENEMIES, getEnv } from "@/lib/engine/content";
import { projectToScreen } from "@/lib/engine/projection";
import type { Enemy, GameState } from "@/lib/engine/types";
import type { HudPalette } from "./palette";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function mixColor(a: number, b: number, t: number): number {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function enemyBlipColor(e: Enemy, state: GameState, pal: HudPalette): number {
  if (state.lock.state === "LOCKED" && state.lock.candidateId === e.id) return pal.cyan;
  if (state.lock.candidateId === e.id) return pal.yellow;
  if (e.type === "weakpoint") return e.lockable ? pal.cyan : pal.muted;
  return pal.red;
}

/** Circular radar with blips, a sweep line and off-screen arrows. */
export function drawRadar(
  g: Phaser.GameObjects.Graphics,
  state: GameState,
  cx: number,
  cy: number,
  R: number,
  pal: HudPalette
): void {
  const t = state.camera.time;

  g.fillStyle(pal.dark, 0.55);
  g.fillCircle(cx, cy, R);

  g.lineStyle(1.5, pal.cyan, 0.85);
  g.strokeCircle(cx, cy, R);
  g.lineStyle(1, pal.cyan, 0.22);
  g.strokeCircle(cx, cy, R * 0.66);
  g.strokeCircle(cx, cy, R * 0.33);
  g.lineBetween(cx - R, cy, cx + R, cy);
  g.lineBetween(cx, cy - R, cx, cy + R);

  // sweep
  const sweep = (t * 1.5) % (Math.PI * 2);
  g.lineStyle(2, pal.cyan, 0.55);
  g.lineBetween(cx, cy, cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
  g.lineStyle(1, pal.cyan, 0.2);
  g.lineBetween(cx, cy, cx + Math.cos(sweep - 0.3) * R, cy + Math.sin(sweep - 0.3) * R);

  // player marker
  g.fillStyle(pal.cyan, 1);
  g.fillTriangle(cx, cy - 5, cx - 4, cy + 4, cx + 4, cy + 4);

  for (const e of state.enemies) {
    if (!e.alive) continue;
    const forward = clamp((-e.pos.z - 6) / 190, 0, 1);
    const lateral = clamp(e.pos.x / 115, -1, 1);
    let bx = cx + lateral * R * 0.86;
    let by = cy - forward * R * 0.86;
    const d = Math.hypot(bx - cx, by - cy);
    if (d > R - 6) {
      bx = cx + ((bx - cx) / d) * (R - 6);
      by = cy + ((by - cy) / d) * (R - 6);
    }
    const col = enemyBlipColor(e, state, pal);
    const size = e.type === "boss" ? 5 : e.type === "heavy" || e.type === "jammer" ? 3.4 : 2.4;
    g.fillStyle(col, e.type === "weakpoint" && !e.lockable ? 0.4 : 0.95);
    if (e.type === "weakpoint") g.fillRect(bx - size / 2, by - size / 2, size, size);
    else g.fillCircle(bx, by, size);

    // Off-screen arrows: threats outside the current view, on the radar rim.
    if (!e.screen.visible && e.type !== "weakpoint" && e.type !== "boss") {
      const dx = bx - cx;
      const dy = by - cy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const px = cx + ux * (R + 8);
      const py = cy + uy * (R + 8);
      const nx = -uy;
      const ny = ux;
      g.fillStyle(e.type === "heavy" || e.type === "jammer" ? pal.red : pal.orange, 0.95);
      g.fillTriangle(
        px + ux * 7,
        py + uy * 7,
        px - ux * 4 + nx * 4,
        py - uy * 4 + ny * 4,
        px - ux * 4 - nx * 4,
        py - uy * 4 - ny * 4
      );
    }
  }
}

/** Flat 2D fallback world, drawn by Phaser when WebGL is missing or lost. */
export function drawFlatBackground(
  g: Phaser.GameObjects.Graphics,
  state: GameState,
  W: number,
  H: number,
  pal: HudPalette
): void {
  const env = getEnv(state.env);
  const skyTop = parseInt(env.skyTop.slice(1), 16);
  const skyBottom = parseInt(env.skyBottom.slice(1), 16);
  const terrain = parseInt(env.terrain.slice(1), 16);
  const terrainLine = parseInt(env.terrainLine.slice(1), 16);
  const cloud = parseInt(env.cloud.slice(1), 16);
  const t = state.camera.time;
  const horizon = Math.round(H * 0.56);

  g.clear();

  const bands = 18;
  for (let i = 0; i < bands; i++) {
    const k = i / (bands - 1);
    g.fillStyle(mixColor(skyTop, skyBottom, k), 1);
    g.fillRect(0, Math.floor((horizon * i) / bands), W, Math.ceil(horizon / bands) + 1);
  }
  g.fillStyle(terrain, 1);
  g.fillRect(0, horizon, W, H - horizon);
  g.fillStyle(terrainLine, 0.1);
  g.fillRect(0, horizon, W, 3);

  // ground lines moving toward the viewer
  for (let i = 0; i < 10; i++) {
    const y = horizon + (((i * 47 + t * 150) % (H - horizon)) / (H - horizon)) ** 1.8 * (H - horizon);
    g.lineStyle(1, terrainLine, 0.12);
    g.lineBetween(0, Math.round(y), W, Math.round(y));
  }
  // horizon rays
  const vx = W * 0.5 - (state.aim.valid ? (state.aim.x - W * 0.5) * 0.15 : 0);
  g.lineStyle(1, terrainLine, 0.1);
  for (let i = -4; i <= 4; i++) {
    g.lineBetween(vx, horizon, vx + i * W * 0.18, H);
  }

  // clouds
  for (let i = 0; i < 7; i++) {
    const speed = 14 + i * 4;
    const x = ((i * 263 + t * speed) % (W + 320)) - 160;
    const y = horizon - 30 - ((i * 37) % 110);
    const rw = 120 + (i % 3) * 50;
    g.fillStyle(cloud, 0.14);
    g.fillEllipse(x, y, rw, rw * 0.3);
    g.fillEllipse(x + rw * 0.25, y - 8, rw * 0.6, rw * 0.24);
  }

  const aspect = state.aspect || W / Math.max(1, H);

  // explosions and hits
  for (const f of state.fx) {
    const p = projectToScreen(f.pos, aspect, W, H, 1);
    const k = clamp(f.age / f.life, 0, 1);
    const col = parseInt(f.color.slice(1), 16);
    const rad = (f.kind === "explosion" ? 26 : 8) * f.size * (0.5 + k * 1.8) * (H / 900);
    g.fillStyle(col, (1 - k) * 0.45);
    g.fillCircle(p.x, p.y, rad);
    g.lineStyle(2, col, (1 - k) * 0.9);
    g.strokeCircle(p.x, p.y, rad * 0.8);
  }

  // enemies
  for (const e of state.enemies) {
    if (!e.alive || !e.screen.visible) continue;
    const x = e.screen.x;
    const y = e.screen.y;
    const s = Math.max(8, e.screen.radius);
    const def = ENEMIES[e.type];
    let col = parseInt(def.color.slice(1), 16);
    if (state.lock.state === "LOCKED" && state.lock.candidateId === e.id) col = pal.cyan;
    else if (state.lock.candidateId === e.id) col = pal.yellow;
    if (e.hitFlash > 0.2) col = 0xffffff;

    g.lineStyle(2, col, 0.9);
    g.fillStyle(0x0b1a33, 0.85);

    if (e.type === "weakpoint") {
      g.fillCircle(x, y, s);
      g.lineStyle(2, e.lockable ? pal.cyan : pal.muted, e.lockable ? 0.95 : 0.5);
      g.strokeCircle(x, y, s);
      g.strokeCircle(x, y, s * 1.6);
    } else if (e.type === "boss") {
      g.fillStyle(0x16264a, 0.95);
      g.fillRect(x - s * 0.9, y - s * 0.32, s * 1.8, s * 0.64);
      g.fillRect(x - s * 1.25, y - s * 0.14, s * 0.38, s * 0.42);
      g.fillRect(x + s * 0.87, y - s * 0.14, s * 0.38, s * 0.42);
      g.lineStyle(2, col, 0.9);
      g.strokeRect(x - s * 0.9, y - s * 0.32, s * 1.8, s * 0.64);
      g.fillStyle(pal.red, 0.9);
      g.fillCircle(x, y, s * 0.16);
    } else if (e.type === "heavy") {
      g.fillStyle(col, 0.9);
      g.fillRect(x - s * 1.2, y - s * 0.22, s * 2.4, s * 0.22);
      g.fillTriangle(x, y - s * 0.9, x + s * 0.55, y + s * 0.7, x - s * 0.55, y + s * 0.7);
    } else {
      g.fillTriangle(x, y + s, x + s * 1.3, y - s * 0.6, x - s * 1.3, y - s * 0.6);
      g.strokeTriangle(x, y + s, x + s * 1.3, y - s * 0.6, x - s * 1.3, y - s * 0.6);
    }
  }

  // projectiles (tracers)
  for (const p of state.projectiles) {
    const k = clamp(p.age / p.life, 0, 1);
    const a = projectToScreen(p.from, aspect, W, H, 1);
    const b = projectToScreen(p.to, aspect, W, H, 1);
    const hx = a.x + (b.x - a.x) * k;
    const hy = a.y + (b.y - a.y) * k;
    g.lineStyle(p.player ? 3 : 2, p.player ? pal.cyan : pal.orange, 0.9);
    g.lineBetween(hx, hy, hx + (b.x - a.x) * 0.06, hy + (b.y - a.y) * 0.06);
  }
}
