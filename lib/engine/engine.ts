import { ENEMIES, MODE_SETUP, TRAINING_POSITIONS, getAircraft, getEnv, getMission } from "./content";
import { acquisitionRadius, createEnemy, updateEnemy } from "./ai";
import { initialLock, stepLock } from "./lock";
import { projectToScreen } from "./projection";
import type {
  AimData,
  AircraftDef,
  BossData,
  Enemy,
  EnemyType,
  EngineSettings,
  EnvId,
  FxKind,
  GameEvent,
  GamePhase,
  GameState,
  LockTargetInfo,
  MissionDef,
  ModeId,
  Outcome,
  RenderView,
  RunResult,
  Vec3,
} from "./types";

type ModeSetup = (typeof MODE_SETUP)[ModeId];

export interface EngineOptions {
  mode: ModeId;
  missionId?: string;
  env?: EnvId;
  settings: EngineSettings;
  screenW: number;
  screenH: number;
  onEvent?: (e: GameEvent) => void;
  onEnd?: (r: RunResult) => void;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function mean(arr: number[]) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

const TRAINING_TOTAL = 12;
const TRAINING_HOLD = 0.55;

export class GameEngine {
  state: GameState;
  private settings: EngineSettings;
  private mission: MissionDef | undefined;
  private setup: ModeSetup;
  private aircraft: AircraftDef;
  private onEvent: (e: GameEvent) => void;
  private onEnd: (r: RunResult) => void;
  private nextId = 1;
  private fireRequested = false;
  private pendingAim: AimData;
  private cleanLock = true;
  private finished = false;
  private stabilitySum = 0;
  private stabilitySq = 0;
  private stabilityN = 0;
  private stabilityCandidate: number | null = null;
  private dir = {
    spawnTimer: 1.0,
    spawnIdx: 0,
    spawnsLeft: 0,
    bossSpawned: false,
    endRequested: false,
    waveCleared: false,
  };

  constructor(opts: EngineOptions) {
    this.settings = opts.settings;
    const mode = opts.mode;
    const setup = MODE_SETUP[mode];
    const mission = mode === "campaign" ? getMission(opts.missionId ?? "m1") ?? getMission("m1") : undefined;
    const aircraft = getAircraft(opts.settings.aircraftId);
    const envId = opts.env ?? mission?.env ?? setup.env;
    const env = getEnv(envId);
    const w = opts.screenW;
    const h = opts.screenH;
    this.setup = setup;
    this.mission = mission;
    this.aircraft = aircraft;
    this.onEvent = opts.onEvent ?? (() => {});
    this.onEnd = opts.onEnd ?? (() => {});
    this.pendingAim = { x: w / 2, y: h / 2, valid: false, confidence: 0, reason: "No aim input", source: "mouse" };

    const timeLimit = mission?.timeLimit ?? setup.timeLimit;
    const targetKills = mission?.targetKills ?? setup.targetKills;

    this.state = {
      mode,
      missionId: mission?.id,
      missionName: mission?.name,
      env: env.id,
      phase: "playing",
      time: 0,
      timeLimit,
      timeLeft: timeLimit,
      intermission: 0,
      score: 0,
      xp: 0,
      credits: 0,
      combo: 0,
      comboTimer: 0,
      comboMax: 0,
      hull: aircraft.hull,
      maxHull: aircraft.hull,
      shield: aircraft.shield,
      maxShield: aircraft.shield,
      shieldDelay: 0,
      heat: 0,
      overheating: false,
      fireCooldown: 0,
      enemies: [],
      projectiles: [],
      fx: [],
      popups: [],
      aim: { ...this.pendingAim },
      lock: initialLock(),
      camera: { yaw: 0, pitch: 0, roll: 0, shake: 0, time: 0 },
      objective: mission?.objective ?? setup.objective,
      wave: mode === "survival" ? 1 : 0,
      kills: 0,
      targetKills,
      objectiveKills: 0,
      objectiveTotal: targetKills,
      allyHull: mission?.allyHull ?? 0,
      maxAllyHull: mission?.allyHull ?? 0,
      boss: null,
      jammerLevel: 0,
      hitFlash: 0,
      lowHullFlash: 0,
      lockFlash: 0,
      evadeFlash: 0,
      training:
        mode === "training"
          ? { target: null, index: 0, total: TRAINING_TOTAL, nextIn: 0.9, hitFlash: 0 }
          : null,
      stats: {
        shots: 0,
        hits: 0,
        lockAttempts: 0,
        locksCompleted: 0,
        lockBreaks: 0,
        reactionMs: [],
        lockMs: [],
        stabilityPx: [],
        gazeFrames: 0,
        gazeValidFrames: 0,
        kills: 0,
        killsByType: {},
        damageTaken: 0,
        comboMax: 0,
        training:
          mode === "training"
            ? {
                targets: TRAINING_TOTAL,
                completed: 0,
                missed: 0,
                reactionMs: [],
                offTargetPx: [],
                stabilityPx: [],
                avgOffTargetPx: 0,
                avgStabilityPx: 0,
              }
            : undefined,
      },
      result: null,
      viewMode: "2d",
      screenW: w,
      screenH: h,
      aspect: w / Math.max(1, h),
      aircraftName: aircraft.name,
      homePoint: { x: w / 2, y: h * 0.48 },
    };

    if (mode === "survival") {
      this.dir.spawnsLeft = 5 + this.state.wave * 2;
    }
  }

  // ---------------------------------------------------------------- public API

  setAim(x: number, y: number, valid: boolean, confidence: number, reason: string, source: AimData["source"]): void {
    const w = this.state.screenW;
    const h = this.state.screenH;
    this.pendingAim = {
      x: clamp(x, 0, w),
      y: clamp(y, 0, h),
      valid,
      confidence: clamp(confidence, 0, 1),
      reason,
      source,
    };
  }

  requestFire(): void {
    this.fireRequested = true;
  }

  pause(): void {
    if (this.state.phase === "playing") this.state.phase = "paused";
  }

  resume(): void {
    if (this.state.phase === "paused") this.state.phase = "playing";
  }

  requestEnd(): void {
    this.dir.endRequested = true;
  }

  resize(w: number, h: number): void {
    const s = this.state;
    s.screenW = w;
    s.screenH = h;
    s.aspect = w / Math.max(1, h);
    s.homePoint = { x: w / 2, y: h * 0.48 };
  }

  /** Frame step. Call from the Phaser scene loop only. */
  tick(dtRaw: number, view: RenderView | null): void {
    const s = this.state;
    const dt = clamp(dtRaw, 0, 0.05);

    if (s.phase === "over") {
      s.camera.time += dt;
      this.stepCamera(dt);
      this.ageEffects(dt);
      this.ageProjectiles(dt, false);
      this.draw(view, dt);
      return;
    }
    if (s.phase !== "playing") return;

    // 1. Input and clocks
    s.aim = { ...this.pendingAim };
    if (s.aim.source === "gaze") {
      s.stats.gazeFrames++;
      if (s.aim.valid) s.stats.gazeValidFrames++;
    }
    s.time += dt;
    s.camera.time += dt;
    if (s.timeLimit > 0) s.timeLeft = Math.max(0, s.timeLeft - dt);
    this.stepTimers(dt);
    this.stepCamera(dt);

    // 2. World: spawns, enemy movement, boss, training, enemy fire
    this.updateDirector(dt);
    for (const e of s.enemies) {
      if (!e.alive) continue;
      updateEnemy(
        e,
        s,
        { isCandidate: s.lock.candidateId === e.id, isLocked: s.lock.state === "LOCKED" && s.lock.candidateId === e.id },
        dt
      );
    }
    const jamTarget = s.enemies.some((e) => e.alive && e.type === "jammer") ? 1 : 0;
    s.jammerLevel += (jamTarget - s.jammerLevel) * Math.min(1, dt * 2.2);
    this.updateBoss(dt);
    this.updateTraining(dt);
    this.fireEnemyWeapons(dt);
    this.ageEffects(dt);
    this.ageProjectiles(dt, true);

    // 3. View: fills enemy.screen (3D projection) or falls back to flat projection
    this.draw(view, dt);

    // 4. Gaze lock, then weapons and score
    this.updateLock(dt);
    // Head tracking fires by itself when a lock is complete. Any head aim on a
    // locked ship destroys it without a key press. Mouse aim keeps manual fire.
    const headAim = s.aim.source === "gaze";
    if ((this.settings.autoFire || headAim) && s.lock.state === "LOCKED") this.fireRequested = true;
    if (this.fireRequested) {
      this.fireRequested = false;
      this.tryFire();
    }

    // 5. End conditions
    this.checkEnd();
  }

  // ------------------------------------------------------------------ internals

  private draw(view: RenderView | null, dt: number): void {
    const s = this.state;
    if (view) {
      s.viewMode = view.mode;
      view.render(s, dt);
    } else {
      s.viewMode = "2d";
      for (const e of s.enemies) {
        e.screen = projectToScreen(e.pos, s.aspect, s.screenW, s.screenH, ENEMIES[e.type].worldRadius);
      }
    }
  }

  private emit(e: GameEvent): void {
    this.onEvent(e);
  }

  private stepTimers(dt: number): void {
    const s = this.state;
    s.comboTimer = Math.max(0, s.comboTimer - dt);
    if (s.comboTimer <= 0) s.combo = 0;
    s.fireCooldown = Math.max(0, s.fireCooldown - dt);
    s.heat = Math.max(0, s.heat - this.aircraft.cooling * dt);
    if (s.overheating && s.heat <= 0.3) s.overheating = false;
    if (s.shieldDelay > 0) s.shieldDelay -= dt;
    else s.shield = Math.min(s.maxShield, s.shield + 3 * dt);
    s.hitFlash = Math.max(0, s.hitFlash - dt * 1.6);
    s.lockFlash = Math.max(0, s.lockFlash - dt * 1.8);
    s.evadeFlash = Math.max(0, s.evadeFlash - dt * 1.8);
    s.lowHullFlash = s.hull / s.maxHull < 0.3 ? 0.5 + 0.5 * Math.sin(s.time * 6) : 0;
    if (s.training) s.training.hitFlash = Math.max(0, s.training.hitFlash - dt * 2.5);
  }

  private stepCamera(dt: number): void {
    const s = this.state;
    const c = s.camera;
    let ty = 0;
    let tp = 0;
    if (this.settings.swayAllowed && s.aim.valid && s.phase !== "over") {
      const nx = (s.aim.x - s.screenW / 2) / Math.max(1, s.screenW);
      const ny = (s.aim.y - s.screenH / 2) / Math.max(1, s.screenH);
      ty = clamp(nx * 0.22 * this.aircraft.handling, -0.09, 0.09);
      tp = clamp(-ny * 0.16 * this.aircraft.handling, -0.07, 0.07);
    }
    const k = Math.min(1, dt * 3.2);
    c.yaw += (ty - c.yaw) * k;
    c.pitch += (tp - c.pitch) * k;
    const rollTarget = -c.yaw * 0.9 + (this.settings.swayAllowed ? Math.sin(c.time * 0.5) * 0.006 : 0);
    c.roll += (rollTarget - c.roll) * Math.min(1, dt * 2.2);
    c.shake = Math.max(0, c.shake - dt * 1.8);
  }

  private nextIdValue(): number {
    return this.nextId++;
  }

  private aliveTravelEnemies(): number {
    return this.state.enemies.filter((e) => e.alive && e.type !== "weakpoint" && e.type !== "boss").length;
  }

  private spawn(type: EnemyType, speedMul = 1): Enemy {
    const s = this.state;
    const e = createEnemy(s, type, this.nextIdValue(), { speedMul });
    s.enemies.push(e);
    return e;
  }

  private updateDirector(dt: number): void {
    const s = this.state;
    const d = this.dir;

    if (s.mode === "training") return;

    if (s.mode === "boss" || (s.mode === "campaign" && this.mission?.boss)) {
      if (!d.bossSpawned) {
        d.bossSpawned = true;
        this.startBoss();
      }
      return;
    }

    if (s.mode === "survival") {
      if (s.intermission > 0) {
        s.intermission -= dt;
        if (s.intermission <= 0) {
          s.wave++;
          d.spawnsLeft = 5 + s.wave * 2;
          d.spawnTimer = 0.6;
          this.popup(s.screenW / 2, s.screenH * 0.28, `WAVE ${s.wave}`, "#FFD166", 1.4);
          this.emit({ type: "wave", wave: s.wave });
        }
        return;
      }
      const alive = this.aliveTravelEnemies();
      const maxAlive = Math.min(2 + s.wave, 6);
      d.spawnTimer -= dt;
      if (d.spawnsLeft > 0) {
        if (alive < maxAlive && d.spawnTimer <= 0) {
          this.spawn(this.survivalType(s.wave), 1 + 0.06 * (s.wave - 1));
          d.spawnsLeft--;
          d.spawnTimer = Math.max(0.7, 1.7 - s.wave * 0.08) * (0.85 + Math.random() * 0.3);
        }
      } else if (alive === 0) {
        const bonus = s.wave * 60;
        s.score += bonus;
        s.hull = Math.min(s.maxHull, s.hull + 12);
        s.intermission = 2.5;
        this.popup(s.screenW / 2, s.screenH * 0.3, `WAVE CLEAR  +${bonus}`, "#3DFFA2", 1.5);
      }
      return;
    }

    // Dogfight and campaign
    const maxAlive = this.mission?.maxAlive ?? this.setup.maxAlive;
    const interval = this.mission?.spawnInterval ?? this.setup.spawnInterval;
    const types = this.mission?.spawnTypes ?? this.setup.spawnTypes;
    const alive = this.aliveTravelEnemies();
    d.spawnTimer -= dt;
    if (alive < maxAlive && d.spawnTimer <= 0) {
      const type = types[d.spawnIdx % types.length];
      d.spawnIdx++;
      this.spawn(type, 1);
      d.spawnTimer = interval * (0.85 + Math.random() * 0.3);
    }
    // Avoid stale enemies piling up if a player ignores one.
    if (s.enemies.length > 14) {
      s.enemies = s.enemies.filter((e) => e.alive);
    }
  }

  private survivalType(wave: number): EnemyType {
    const w = Math.min(wave, 8);
    if (w <= 1) return "scout";
    if (w === 2) return Math.random() < 0.45 ? "fighter" : "scout";
    if (w === 3) {
      const r = Math.random();
      return r < 0.4 ? "fighter" : r < 0.75 ? "interceptor" : "scout";
    }
    if (w === 4) {
      const r = Math.random();
      return r < 0.3 ? "heavy" : r < 0.65 ? "fighter" : "interceptor";
    }
    const r = Math.random();
    return r < 0.25 ? "heavy" : r < 0.5 ? "jammer" : r < 0.78 ? "interceptor" : "fighter";
  }

  // ------------------------------------------------------------------- boss

  private startBoss(): void {
    const s = this.state;
    const bossEnemy = createEnemy(s, "boss", this.nextIdValue());
    s.enemies.push(bossEnemy);
    const boss: BossData = {
      id: bossEnemy.id,
      name: "LEVIATHAN",
      phase: "shield",
      phaseIndex: 0,
      timer: 4.5,
      maxHp: ENEMIES.boss.hp,
      hp: ENEMIES.boss.hp,
      weakPointIds: [],
    };
    s.boss = boss;
    s.targetKills = 1;
    s.objectiveTotal = 1;
    s.objectiveKills = 0;
    s.objective = "Destroy the Leviathan";
    this.popup(s.screenW / 2, s.screenH * 0.3, "LEVIATHAN INBOUND", "#FF3B5C", 1.8);
    this.emit({ type: "warning", text: "LEVIATHAN INBOUND" });
  }

  private spawnWeakPoints(boss: BossData): void {
    const s = this.state;
    s.enemies = s.enemies.filter((e) => !(e.parentId === boss.id && e.type === "weakpoint"));
    const base = boss.phaseIndex * 1.15 + Math.random() * 0.4;
    const radius = 16 + boss.phaseIndex * 2;
    boss.weakPointIds = [];
    for (let i = 0; i < 3; i++) {
      const w = createEnemy(s, "weakpoint", this.nextIdValue(), {
        parentId: boss.id,
        orbitAngle: base + (i * Math.PI * 2) / 3,
        orbitRadius: radius,
        orbitSpeed: (boss.phaseIndex >= 2 ? 0.8 : 0.45) * (boss.phaseIndex % 2 === 0 ? 1 : -1),
        lockable: false,
      });
      s.enemies.push(w);
      boss.weakPointIds.push(w.id);
    }
  }

  private updateBoss(dt: number): void {
    const s = this.state;
    const boss = s.boss;
    if (!boss) return;
    const bossEnemy = s.enemies.find((e) => e.id === boss.id);
    if (!bossEnemy || !bossEnemy.alive) return;

    boss.timer -= dt;
    const weakAlive = s.enemies.filter((e) => e.parentId === boss.id && e.alive && e.type === "weakpoint");

    if (boss.phase === "shield") {
      for (const w of weakAlive) w.lockable = false;
      if (boss.timer <= 0) {
        this.spawnWeakPoints(boss);
        boss.phase = boss.phaseIndex >= 2 ? "rage" : "exposed";
        boss.timer = 15 - boss.phaseIndex * 1.5;
        s.lockFlash = 0.6;
        this.popup(s.screenW / 2, s.screenH * 0.32, "SHIELD DOWN — LOCK THE WEAK POINTS", "#22E6FF", 1.8);
        this.emit({ type: "warning", text: "SHIELD DOWN" });
      }
      return;
    }

    for (const w of weakAlive) w.lockable = true;

    if (weakAlive.length === 0) {
      if (boss.hp <= 0) {
        this.destroyBoss(bossEnemy, boss);
        return;
      }
      boss.phaseIndex++;
      boss.phase = "shield";
      boss.timer = 4.5;
      s.enemies = s.enemies.filter((e) => e.parentId !== boss.id);
      this.popup(s.screenW / 2, s.screenH * 0.32, "SHIELD RISING", "#FFD166", 1.4);
      this.emit({ type: "warning", text: "SHIELD RISING" });
      return;
    }

    if (boss.timer <= 0) {
      for (const w of weakAlive) w.alive = false;
      s.enemies = s.enemies.filter((e) => e.parentId !== boss.id);
      boss.phase = "shield";
      boss.timer = 4.2;
      this.popup(s.screenW / 2, s.screenH * 0.32, "SHIELD RESTORED", "#FFD166", 1.4);
      this.emit({ type: "warning", text: "SHIELD RESTORED" });
    }
  }

  private destroyBoss(bossEnemy: Enemy, boss: BossData): void {
    const s = this.state;
    const def = ENEMIES.boss;
    bossEnemy.alive = false;
    s.kills++;
    s.stats.kills++;
    s.stats.killsByType.boss = (s.stats.killsByType.boss ?? 0) + 1;
    s.objectiveKills = 1;
    s.score += def.score;
    s.xp += def.xp;
    s.credits += def.credits;
    s.enemies = s.enemies.filter((e) => e.parentId !== boss.id);
    this.fx("explosion", bossEnemy.pos, "#FF8A3D", 5, 1.6);
    this.fx("explosion", { x: bossEnemy.pos.x + 6, y: bossEnemy.pos.y + 3, z: bossEnemy.pos.z + 2 }, "#22E6FF", 4, 1.3);
    this.popup(s.screenW / 2, s.screenH * 0.36, "LEVIATHAN DESTROYED  +" + def.score, "#22E6FF", 2.2);
    this.emit({ type: "explosion", enemyType: "boss", big: true });
  }

  // --------------------------------------------------------------- training

  private updateTraining(dt: number): void {
    const s = this.state;
    const t = s.training;
    if (!t) return;

    if (!t.target) {
      if (t.index >= t.total) return;
      t.nextIn -= dt;
      if (t.nextIn <= 0) {
        const idx = t.index;
        let px: number;
        let py: number;
        let label: string;
        if (idx < TRAINING_POSITIONS.length) {
          const p = TRAINING_POSITIONS[idx];
          px = p.x;
          py = p.y;
          label = p.label;
        } else {
          px = 0.22 + Math.random() * 0.56;
          py = 0.24 + Math.random() * 0.52;
          label = "RANDOM";
        }
        t.target = {
          id: idx + 1,
          x: px * s.screenW,
          y: py * s.screenH,
          radius: clamp(Math.min(s.screenW, s.screenH) * 0.055, 34, 64),
          spawnedAt: s.time,
          progress: 0,
          offTargetSum: 0,
          offTargetSq: 0,
          samples: 0,
          lockedAt: null,
          label,
        };
      }
      return;
    }

    const tg = t.target;
    if (!s.aim.valid) {
      tg.progress = Math.max(0, tg.progress - dt * 0.7);
      return;
    }
    const d = Math.hypot(s.aim.x - tg.x, s.aim.y - tg.y);
    tg.samples++;
    tg.offTargetSum += d;
    tg.offTargetSq += d * d;
    if (d <= tg.radius) {
      if (tg.lockedAt === null) tg.lockedAt = s.time;
      tg.progress = Math.min(1, tg.progress + dt / TRAINING_HOLD);
    } else {
      tg.progress = Math.max(0, tg.progress - dt * 0.7);
    }

    if (tg.progress >= 1) {
      const ts = s.stats.training;
      const avg = tg.samples > 0 ? tg.offTargetSum / tg.samples : 0;
      const variance = tg.samples > 1 ? Math.max(0, tg.offTargetSq / tg.samples - avg * avg) : 0;
      const jitter = Math.sqrt(variance);
      if (ts) {
        ts.completed++;
        ts.reactionMs.push((s.time - tg.spawnedAt) * 1000);
        ts.offTargetPx.push(avg);
        ts.stabilityPx.push(jitter);
      }
      s.stats.reactionMs.push((s.time - tg.spawnedAt) * 1000);
      s.stats.lockMs.push((s.time - tg.spawnedAt) * 1000);
      s.stats.locksCompleted++;
      s.stats.lockAttempts++;
      const gain = 100 + Math.max(0, Math.round(300 - avg * 4));
      s.score += gain;
      s.xp += 15;
      s.credits += 2;
      s.combo++;
      s.comboMax = Math.max(s.comboMax, s.combo);
      s.comboTimer = 3.5;
      this.popup(tg.x, tg.y - tg.radius - 18, `LOCKED  +${gain}`, "#22E6FF", 1.0);
      t.hitFlash = 1;
      t.target = null;
      t.index++;
      t.nextIn = 0.55;
      s.lockFlash = 1;
      this.emit({ type: "lock" });
    }
  }

  // ----------------------------------------------------------- enemy weapons

  private fireEnemyWeapons(dt: number): void {
    const s = this.state;
    for (const e of s.enemies) {
      if (!e.alive) continue;
      const def = ENEMIES[e.type];
      if (def.fireInterval <= 0 || def.damage <= 0) continue;
      if (e.type === "weakpoint") continue;
      if (e.age < 1.5 || e.pos.z < -138) continue;
      e.fireTimer -= dt;
      if (e.fireTimer > 0) continue;
      const rage = s.boss && s.boss.phase === "rage" ? 0.6 : 1;
      e.fireTimer = def.fireInterval * (0.8 + Math.random() * 0.5) * rage;
      const toAlly = s.maxAllyHull > 0 && Math.random() < 0.55;
      const miss = !toAlly && Math.random() < 0.4;
      const life = e.type === "heavy" ? 1.05 : 0.85;
      s.projectiles.push({
        id: this.nextIdValue(),
        from: cloneVec(e.pos),
        to: miss
          ? { x: (Math.random() * 2 - 1) * s.screenW * 0.55, y: (Math.random() * 2 - 1) * s.screenH * 0.55, z: 0 }
          : toAlly
            ? { x: s.screenW * 0.2, y: s.screenH * 0.8, z: 0 }
            : { x: 0, y: -6, z: 2 },
        age: 0,
        life,
        player: false,
        damage: miss ? 0 : def.damage,
        toAlly,
      });
      if (e.type === "heavy" || e.type === "jammer") {
        s.evadeFlash = Math.max(s.evadeFlash, 0.35);
      }
    }
  }

  private ageProjectiles(dt: number, applyDamage: boolean): void {
    const s = this.state;
    for (const p of s.projectiles) p.age += dt;
    const done = s.projectiles.filter((p) => p.age >= p.life);
    s.projectiles = s.projectiles.filter((p) => p.age < p.life);
    if (!applyDamage) return;
    for (const p of done) {
      if (p.player) continue;
      if (p.damage <= 0) {
        // Missed enemy shot: no damage.
      } else if (p.toAlly && s.maxAllyHull > 0) {
        s.allyHull = Math.max(0, s.allyHull - p.damage * 0.7);
        this.popup(s.screenW * 0.24, s.screenH * 0.84, `ALLY -${Math.round(p.damage * 0.7)}`, "#FF8A3D", 0.8);
      } else {
        this.damagePlayer(p.damage);
      }
    }
  }

  private damagePlayer(amount: number): void {
    const s = this.state;
    let left = amount;
    if (s.shield > 0) {
      const absorbed = Math.min(s.shield, left);
      s.shield -= absorbed;
      left -= absorbed;
    }
    if (left > 0) s.hull = Math.max(0, s.hull - left);
    s.shieldDelay = 4;
    s.stats.damageTaken += amount;
    s.hitFlash = 1;
    s.camera.shake = Math.min(1, s.camera.shake + 0.6);
    this.popup(s.screenW * 0.5, s.screenH * 0.62, `HULL HIT -${amount}`, "#FF3B5C", 0.8);
    this.emit({ type: "hullHit" });
  }

  // ------------------------------------------------------------- lock + fire

  private updateLock(dt: number): void {
    const s = this.state;
    // Head aim is slower to place than a mouse, so it locks much faster and
    // grabs targets from a wider area. Ships get destroyed before they pass.
    const headAim = s.aim.source === "gaze";
    const targets: LockTargetInfo[] = [];
    for (const e of s.enemies) {
      if (!e.alive || !e.lockable) continue;
      targets.push({
        id: e.id,
        x: e.screen.x,
        y: e.screen.y,
        radius: acquisitionRadius(e, headAim),
        lockTime: ENEMIES[e.type].lockTime * (headAim ? 0.3 : 1),
        alive: e.alive,
        lockable: e.lockable,
      });
    }
    const next = stepLock(s.lock, s.aim.valid, s.aim.x, s.aim.y, targets, dt, this.settings.retentionMs, headAim ? 450 : 400);

    if (next.started) {
      s.stats.lockAttempts++;
      this.cleanLock = true;
      this.stabilitySum = 0;
      this.stabilitySq = 0;
      this.stabilityN = 0;
      this.stabilityCandidate = next.candidateId;
      const e = s.enemies.find((x) => x.id === next.candidateId);
      if (e) {
        if (e.engagedAt === null) {
          e.engagedAt = s.time;
          s.stats.reactionMs.push((s.time - e.spawnTime) * 1000);
        }
        e.candidateAt = s.time;
      }
    }

    if (next.candidateId !== null && next.state === "ACQUIRING" && s.aim.valid) {
      const e = s.enemies.find((x) => x.id === next.candidateId && x.alive);
      if (e) {
        if (this.stabilityCandidate !== next.candidateId) {
          this.stabilityCandidate = next.candidateId;
          this.stabilitySum = 0;
          this.stabilitySq = 0;
          this.stabilityN = 0;
        }
        const d = Math.hypot(s.aim.x - e.screen.x, s.aim.y - e.screen.y);
        this.stabilitySum += d * d;
        this.stabilitySq += d * d * d * d;
        this.stabilityN++;
      }
    }

    if (next.justLocked) {
      s.stats.locksCompleted++;
      const e = s.enemies.find((x) => x.id === next.candidateId);
      if (e && e.candidateAt !== null) {
        const dur = s.time - e.candidateAt;
        s.stats.lockMs.push(dur * 1000);
        const def = ENEMIES[e.type];
        const lockTime = def.lockTime * (headAim ? 0.3 : 1);
        this.cleanLock = dur - lockTime < lockTime * 0.5;
      }
      if (this.stabilityN > 0) {
        s.stats.stabilityPx.push(Math.sqrt(this.stabilitySum / this.stabilityN));
      }
      s.lockFlash = 1;
      this.emit({ type: "lock" });
    }

    if (next.justLost) {
      s.stats.lockBreaks++;
      this.emit({ type: "lockLost" });
    }

    s.lock = next;
  }

  private tryFire(): void {
    const s = this.state;
    if (s.phase !== "playing") return;
    if (s.fireCooldown > 0 || s.overheating) return;

    const ac = this.aircraft;
    s.stats.shots++;
    s.heat = Math.min(1, s.heat + ac.heatPerShot);
    if (s.heat >= 1) s.overheating = true;
    s.fireCooldown = 0.16;
    this.emit({ type: "fire", player: true });

    const target = s.lock.state === "LOCKED" ? s.enemies.find((e) => e.id === s.lock.candidateId && e.alive) : undefined;

    if (!target) {
      s.combo = 0;
      if (s.aim.valid) this.popup(s.aim.x + 18, s.aim.y - 12, "MISS", "#8CA3C4", 0.5);
      return;
    }

    const def = ENEMIES[target.type];
    s.stats.hits++;
    s.combo++;
    s.comboMax = Math.max(s.comboMax, s.combo);
    s.comboTimer = 3.5;
    const mult = 1 + Math.min(s.combo - 1, 10) * 0.1;
    const gain = Math.round(def.score * (this.cleanLock ? 1.25 : 1) * mult);
    s.score += gain;
    s.xp += def.xp;
    s.credits += def.credits;

    s.projectiles.push({
      id: this.nextIdValue(),
      from: { x: 0, y: -4.5, z: -5 },
      to: cloneVec(target.pos),
      age: 0,
      life: 0.1,
      player: true,
      damage: ac.damage,
      toAlly: false,
    });
    this.fx("hit", target.pos, "#22E6FF", 1, 0.35);
    target.hitFlash = 1;
    target.hp -= ac.damage;
    this.popup(target.screen.x, target.screen.y - Math.max(24, target.screen.radius) - 8, `+${gain}`, "#3DFFA2", 0.9);
    this.emit({ type: "hit", enemyType: target.type });

    if (target.hp <= 0) this.killEnemy(target);
  }

  private killEnemy(e: Enemy): void {
    const s = this.state;
    if (!e.alive) return;
    e.alive = false;
    const def = ENEMIES[e.type];
    s.kills++;
    s.stats.kills++;
    s.stats.killsByType[e.type] = (s.stats.killsByType[e.type] ?? 0) + 1;

    if (e.type === "weakpoint") {
      if (s.boss) s.boss.hp = Math.max(0, s.boss.hp - 1);
    } else if (e.type !== "boss") {
      const counts =
        s.mode !== "campaign" || !this.mission?.killTypes || this.mission.killTypes.includes(e.type);
      if (counts && s.objectiveKills < Math.max(1, s.objectiveTotal)) s.objectiveKills++;
    }

    const big = e.type === "heavy" || e.type === "weakpoint" || e.type === "boss";
    this.fx("explosion", e.pos, def.color, big ? 2.2 : 1.4, big ? 0.8 : 0.65);
    // Always mark the destroyed ship so the player sees which one went down.
    this.popup(e.screen.x, e.screen.y + 24, `${def.label} DESTROYED`, "#FFD166", 1.2);
    this.emit({ type: "explosion", enemyType: e.type, big });
  }

  // ------------------------------------------------------------------ helpers

  private popup(x: number, y: number, text: string, color: string, life = 0.9): void {
    this.state.popups.push({ id: this.nextIdValue(), x, y, text, color, age: 0, life });
    if (this.state.popups.length > 28) this.state.popups.splice(0, this.state.popups.length - 28);
  }

  private fx(kind: FxKind, pos: Vec3, color: string, size = 1, life = 0.5): void {
    this.state.fx.push({ id: this.nextIdValue(), kind, pos: cloneVec(pos), color, age: 0, life, size });
    if (this.state.fx.length > 40) this.state.fx.splice(0, this.state.fx.length - 40);
  }

  private ageEffects(dt: number): void {
    const s = this.state;
    for (const f of s.fx) f.age += dt;
    s.fx = s.fx.filter((f) => f.age < f.life);
    for (const p of s.popups) p.age += dt;
    s.popups = s.popups.filter((p) => p.age < p.life);
  }

  // ---------------------------------------------------------------- end game

  private checkEnd(): void {
    const s = this.state;
    if (this.finished || s.phase !== "playing") return;

    if (s.mode === "training") {
      if (s.training && s.training.index >= s.training.total && !s.training.target) {
        this.finish("victory", "Drill complete");
      }
      return;
    }

    if (s.hull <= 0) {
      this.finish("defeat", "Aircraft destroyed");
      return;
    }

    const isBossMode = s.mode === "boss" || (s.mode === "campaign" && !!this.mission?.boss);
    if (isBossMode) {
      const bossEnemy = s.boss ? s.enemies.find((e) => e.id === s.boss!.id) : undefined;
      if (!bossEnemy || !bossEnemy.alive) {
        this.finish("victory", "Leviathan destroyed");
      } else if (s.timeLimit > 0 && s.timeLeft <= 0) {
        this.finish("defeat", "Time expired");
      }
      return;
    }

    if (s.mode === "survival") {
      if (this.dir.endRequested) {
        this.finish("ended", "Sortie ended");
      }
      return;
    }

    if (s.mode === "campaign" && s.maxAllyHull > 0 && s.allyHull <= 0) {
      this.finish("defeat", "Ally craft lost");
      return;
    }

    if (s.targetKills > 0 && s.objectiveKills >= s.targetKills) {
      this.finish("victory", s.mode === "campaign" ? "Mission complete" : "Sector cleared");
      return;
    }

    if (this.dir.endRequested) {
      this.finish("ended", "Sortie ended");
      return;
    }

    if (s.timeLimit > 0 && s.timeLeft <= 0) {
      this.finish("defeat", "Time expired");
    }
  }

  private buildCoach(r: Omit<RunResult, "coach" | "id" | "date" | "training"> & { training?: RunResult["training"] }): string {
    const notes: string[] = [];
    if (r.mode === "training") {
      const avgOff = r.training?.avgOffTargetPx ?? 0;
      const avgStab = r.training?.avgStabilityPx ?? 0;
      if (avgOff > 45) notes.push("Your aim sat far from the target. Try a short recalibration, then point your head at the target.");
      else if (avgStab > 32) notes.push("You reached the targets, but your head aim jittered. Use the High smoothing setting and hold your head steady.");
      else notes.push("Clean, steady head aim. Keep this rhythm for ranked play.");
      if (r.avgReactionMs > 1400) notes.push("Reaction time was slow. Start from the screen center and turn your head to the next ring.");
      return notes.join(" ");
    }
    if (r.shots === 0) {
      notes.push("You did not fire. Wait for TARGET LOCKED, then press Space or click. Head tracking fires on lock.");
    } else if (r.accuracy < 50) {
      notes.push("Many shots went out before the lock ring was full. Fire only when the ring turns cyan.");
    }
    if (r.lockAttempts >= 3 && r.lockSuccess < 55) {
      notes.push("Locks broke often. Hold your head on the target inside the brackets until the ring closes.");
    }
    if (r.trackingUptime < 80 && r.lockAttempts > 0) {
      notes.push("Tracking dropped during play. Check the light and keep your face in frame.");
    }
    if (r.avgReactionMs > 2200 && r.avgReactionMs > 0) {
      notes.push("Targets waited long for your aim. Start your scan from the center of the screen.");
    }
    if (r.outcome !== "victory") {
      notes.push("Short warm-up in Head Training helps before the next run.");
    }
    if (notes.length === 0) notes.push("Strong sortie. Your lock timing and accuracy were both solid.");
    return notes.slice(0, 2).join(" ");
  }

  private finish(outcome: Outcome, reason: string): void {
    const s = this.state;
    if (this.finished) return;
    this.finished = true;
    const st = s.stats;
    const accuracy = st.shots > 0 ? (st.hits / st.shots) * 100 : 0;
    const lockSuccess = st.lockAttempts > 0 ? (st.locksCompleted / st.lockAttempts) * 100 : 0;
    const avgReactionMs = mean(st.reactionMs);
    const avgLockMs = mean(st.lockMs);
    const gazeStabilityPx = mean(st.stabilityPx);
    const trackingUptime = st.gazeFrames > 0 ? (st.gazeValidFrames / st.gazeFrames) * 100 : 100;

    let training;
    if (st.training) {
      const t = st.training;
      training = {
        targets: t.targets,
        completed: t.completed,
        missed: Math.max(0, t.targets - t.completed),
        avgReactionMs: mean(t.reactionMs),
        avgOffTargetPx: mean(t.offTargetPx),
        avgStabilityPx: mean(t.stabilityPx),
        reactionMs: t.reactionMs,
      };
    }

    let stars = 0;
    if (s.mode === "campaign" && outcome === "victory" && this.mission) {
      stars = 1;
      if (s.time <= this.mission.parTime) stars++;
      if (accuracy >= 50) stars++;
    }

    let xp = s.xp + (outcome === "victory" ? 100 : outcome === "ended" ? 30 : 25);
    let credits = s.credits + (outcome === "victory" ? 30 : outcome === "ended" ? 10 : 8);
    if (s.mode === "survival") {
      xp += Math.max(0, s.wave - 1) * 40;
      credits += Math.max(0, s.wave - 1) * 10;
    }

    const victory = outcome === "victory";
    const title =
      outcome === "ended"
        ? "SORTIE COMPLETE"
        : victory
          ? s.mode === "training"
            ? "DRILL COMPLETE"
            : s.mode === "boss" || this.mission?.boss
              ? "LEVIATHAN DESTROYED"
              : s.mode === "campaign"
                ? "MISSION COMPLETE"
                : "SECTOR CLEARED"
          : "SORTIE FAILED";

    const base: Omit<RunResult, "coach" | "id" | "date"> = {
      mode: s.mode,
      missionId: this.mission?.id,
      missionName: this.mission?.name,
      env: s.env,
      outcome,
      title,
      reason,
      score: s.score,
      xp,
      credits,
      accuracy,
      shots: st.shots,
      hits: st.hits,
      lockAttempts: st.lockAttempts,
      locksCompleted: st.locksCompleted,
      lockSuccess,
      avgReactionMs,
      avgLockMs,
      gazeStabilityPx,
      trackingUptime,
      hullRemaining: Math.round(s.hull),
      hullMax: s.maxHull,
      time: s.time,
      wave: s.wave,
      kills: s.kills,
      stars,
      comboMax: s.comboMax,
      aircraft: this.aircraft.name,
      training,
    };

    const result: RunResult = {
      ...base,
      coach: this.buildCoach(base),
      id: `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString(),
    };
    s.result = result;
    s.phase = "over";
    this.onEnd(result);
  }

  getPhase(): GamePhase {
    return this.state.phase;
  }
}
