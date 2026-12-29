import { ENEMIES, TAN_HALF_FOV } from "./content";
import type { Enemy, EnemyType, GameState, Vec3 } from "./types";

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pickSign() {
  return Math.random() < 0.5 ? -1 : 1;
}

/** Pixel radius in which the aim point acquires this target. Head aim gets a wider grab area. */
export function acquisitionRadius(e: Enemy, headAim = false): number {
  const base = Math.max(30, e.screen.radius * 2.0 + 18);
  return headAim ? base * 1.35 : base;
}

export interface SpawnOptions {
  baseX?: number;
  baseY?: number;
  z?: number;
  parentId?: number | null;
  orbitAngle?: number;
  orbitRadius?: number;
  orbitSpeed?: number;
  lockable?: boolean;
  speedMul?: number;
}

export function createEnemy(state: GameState, type: EnemyType, id: number, opts: SpawnOptions = {}): Enemy {
  const def = ENEMIES[type];
  const aspect = state.aspect || 1.78;
  const halfW72 = 72 * TAN_HALF_FOV * aspect;
  const halfH72 = 72 * TAN_HALF_FOV;

  const e: Enemy = {
    id,
    type,
    label: def.label,
    hp: def.hp,
    maxHp: def.hp,
    alive: true,
    lockable: opts.lockable ?? (type !== "boss"),
    pos: { x: 0, y: 0, z: opts.z ?? -140 },
    screen: { x: 0, y: 0, visible: false, radius: 0, dist: 0 },
    spawnTime: state.time,
    engagedAt: null,
    candidateAt: null,
    age: 0,
    baseX: opts.baseX ?? 0,
    baseY: opts.baseY ?? 0,
    ampX: 0,
    ampY: 0,
    freq: 1,
    phase: 0,
    speedMul: opts.speedMul ?? 1,
    dodge: 0,
    dodgeDir: 1,
    dodgeOffsetX: 0,
    dodgeCooldown: 0,
    fireTimer: def.fireInterval > 0 ? def.fireInterval * rand(0.9, 1.6) + 0.8 : 9999,
    hitFlash: 0,
    parentId: opts.parentId ?? null,
    orbitAngle: opts.orbitAngle ?? 0,
    orbitRadius: opts.orbitRadius ?? 0,
    orbitSpeed: opts.orbitSpeed ?? 0,
  };

  if (type === "boss") {
    e.pos = { x: 0, y: 3, z: -108 };
    e.baseX = 0;
    e.baseY = 3;
    return e;
  }

  if (type === "weakpoint") {
    e.pos = { x: 0, y: 3, z: -108 };
    return e;
  }

  // Standard travel enemy: starts far, flies toward the camera, wraps around.
  const z = opts.z ?? -rand(128, 160);
  e.pos = { x: 0, y: 0, z };
  if (opts.baseX !== undefined) e.baseX = opts.baseX;
  else e.baseX = pickSign() * rand(0.2, 0.72) * halfW72;
  if (opts.baseY !== undefined) e.baseY = opts.baseY;
  else e.baseY = pickSign() * rand(0.08, 0.5) * halfH72;
  e.pos.x = e.baseX;
  e.pos.y = e.baseY;

  if (type === "scout") {
    e.ampX = rand(4, 10);
    e.ampY = rand(1.5, 4);
    e.freq = rand(1.5, 2.4);
  } else if (type === "interceptor") {
    e.ampX = rand(3, 8);
    e.ampY = rand(1, 3);
    e.freq = rand(1.1, 1.7);
  } else if (type === "heavy") {
    e.ampX = rand(1, 3);
    e.ampY = rand(0.5, 1.5);
    e.freq = rand(0.3, 0.5);
  } else if (type === "jammer") {
    e.ampX = rand(5, 9);
    e.ampY = rand(2, 4);
    e.freq = rand(0.5, 0.8);
  } else {
    e.ampX = rand(4, 9);
    e.ampY = rand(1.5, 4);
    e.freq = rand(0.8, 1.3);
  }
  e.phase = rand(0, Math.PI * 2);
  // Keep the start point consistent with the oscillation.
  e.pos.x = e.baseX + Math.sin(e.phase) * e.ampX;
  e.pos.y = e.baseY + Math.sin(e.phase * 1.7) * e.ampY;
  return e;
}

/** Wrap an enemy that flew past the camera back to the far distance. */
export function resetEnemyTravel(e: Enemy, state: GameState): void {
  const aspect = state.aspect || 1.78;
  const halfW72 = 72 * TAN_HALF_FOV * aspect;
  const halfH72 = 72 * TAN_HALF_FOV;
  e.age = 0;
  e.spawnTime = state.time;
  e.engagedAt = null;
  e.candidateAt = null;
  e.dodge = 0;
  e.dodgeCooldown = 0;
  e.dodgeOffsetX = 0;
  e.phase = rand(0, Math.PI * 2);
  e.baseX = pickSign() * rand(0.2, 0.72) * halfW72;
  e.baseY = pickSign() * rand(0.08, 0.5) * halfH72;
  e.pos.z = -rand(128, 160);
  e.pos.x = e.baseX + Math.sin(e.phase) * e.ampX;
  e.pos.y = e.baseY + Math.sin(e.phase * 1.7) * e.ampY;
  e.fireTimer = Math.max(e.fireTimer, 1.5);
}

export interface AiContext {
  isCandidate: boolean;
  isLocked: boolean;
}

/** Move one enemy for this frame. Mutates the enemy. */
export function updateEnemy(e: Enemy, state: GameState, ctx: AiContext, dt: number): void {
  e.age += dt;
  e.hitFlash = Math.max(0, e.hitFlash - dt * 4);
  e.dodgeCooldown = Math.max(0, e.dodgeCooldown - dt);

  if (e.type === "boss") {
    const t = state.camera.time;
    e.pos.x = Math.sin(t * 0.22) * 20;
    e.pos.y = 3 + Math.sin(t * 0.37) * 4;
    e.pos.z = -108;
    return;
  }

  if (e.type === "weakpoint") {
    const parent = state.enemies.find((p) => p.id === e.parentId);
    if (!parent) return;
    e.orbitAngle += e.orbitSpeed * dt;
    e.pos.x = parent.pos.x + Math.cos(e.orbitAngle) * e.orbitRadius;
    e.pos.y = parent.pos.y + 2 + Math.sin(e.orbitAngle) * e.orbitRadius * 0.45;
    e.pos.z = parent.pos.z + Math.sin(e.orbitAngle * 0.6) * 5 - 4;
    return;
  }

  const def = ENEMIES[e.type];

  // Interceptor: breaks away when it becomes the lock candidate.
  if (e.type === "interceptor" && ctx.isCandidate && !ctx.isLocked && e.dodge <= 0 && e.dodgeCooldown <= 0 && e.age > 0.5) {
    e.dodge = 0.75;
    e.dodgeCooldown = 2.2;
    e.dodgeDir = e.pos.x > 0 ? -1 : 1;
  }
  if (e.dodge > 0) {
    e.dodge -= dt;
    e.dodgeOffsetX += e.dodgeDir * 46 * dt;
    e.pos.z -= 7 * dt;
  }

  e.pos.z += def.speed * e.speedMul * dt;
  e.pos.x = e.baseX + Math.sin(e.age * e.freq + e.phase) * e.ampX + e.dodgeOffsetX;
  e.pos.y = e.baseY + Math.sin(e.age * e.freq * 0.73 + e.phase * 1.7) * e.ampY;

  if (e.pos.z > -9) {
    resetEnemyTravel(e, state);
  }
}

export function enemyWorldPos(e: Enemy): Vec3 {
  return e.pos;
}
