import type { LockData, LockTargetInfo } from "./types";

export function initialLock(): LockData {
  return {
    state: "TRACKING",
    candidateId: null,
    progress: 0,
    grace: 0,
    retention: 0,
    justLocked: false,
    justLost: false,
    started: false,
    pulse: 0,
  };
}

/**
 * Pure lock state machine.
 * - ACQUIRING: the aim point is inside the candidate's acquisition radius, ring fills.
 * - LOCKED: ring is full. Firing is allowed only in this state.
 * - Grace (250 ms): a small slip pauses progress while acquiring.
 * - Retention (default 300 ms): a short slip after a lock keeps the lock alive.
 * - LOST: the aim input is not valid (face lost, head out of range, low confidence).
 */
export function stepLock(
  prev: LockData,
  aimValid: boolean,
  aimX: number,
  aimY: number,
  targets: LockTargetInfo[],
  dt: number,
  retentionMs: number,
  graceMs = 250
): LockData {
  const lock: LockData = {
    ...prev,
    justLocked: false,
    justLost: false,
    started: false,
    pulse: Math.max(0, prev.pulse - dt * 2.5),
  };

  const live = targets.filter((t) => t.alive && t.lockable);
  const dist = (t: LockTargetInfo) => Math.hypot(t.x - aimX, t.y - aimY);
  const inRange = (t: LockTargetInfo, slack = 0) => dist(t) <= t.radius + slack;

  if (!aimValid) {
    lock.state = "LOST";
    if (lock.candidateId !== null) {
      lock.progress = Math.max(0, lock.progress - dt * 0.9);
      if (lock.progress <= 0) {
        lock.candidateId = null;
        lock.grace = 0;
        lock.retention = 0;
      }
    }
    return lock;
  }

  const cur = live.find((t) => t.id === lock.candidateId) ?? null;

  // 1. Aim is on the current candidate.
  if (cur && inRange(cur, 2)) {
    lock.grace = 0;
    if (lock.progress >= 1) {
      lock.state = "LOCKED";
      lock.retention = retentionMs / 1000;
      return lock;
    }
    lock.state = "ACQUIRING";
    lock.progress = Math.min(1, lock.progress + dt / Math.max(0.1, cur.lockTime));
    if (lock.progress >= 1) {
      lock.state = "LOCKED";
      lock.justLocked = true;
      lock.retention = retentionMs / 1000;
      lock.pulse = 1;
    }
    return lock;
  }

  // 2. Another target is under the aim point: switch to the nearest one and reset progress.
  const near =
    live
      .filter((t) => inRange(t))
      .sort((a, b) => dist(a) - dist(b))[0] ?? null;

  if (near && near.id !== lock.candidateId) {
    lock.candidateId = near.id;
    lock.grace = 0;
    lock.retention = 0;
    lock.state = "ACQUIRING";
    lock.started = true;
    lock.progress = Math.min(1, dt / Math.max(0.1, near.lockTime));
    if (lock.progress >= 1) {
      lock.state = "LOCKED";
      lock.justLocked = true;
      lock.pulse = 1;
      lock.retention = retentionMs / 1000;
    }
    return lock;
  }

  // 3. No candidate at all.
  if (!cur) {
    lock.state = "TRACKING";
    lock.candidateId = null;
    lock.progress = 0;
    lock.grace = 0;
    lock.retention = 0;
    return lock;
  }

  // 4. Candidate exists but the aim point is off it.
  if (lock.progress >= 1) {
    // Locked target: lock retention window.
    lock.retention -= dt;
    if (lock.retention > 0) {
      lock.state = "ACQUIRING";
      return lock;
    }
    lock.state = "TRACKING";
    lock.candidateId = null;
    lock.progress = 0;
    lock.grace = 0;
    lock.retention = 0;
    lock.justLost = true;
    return lock;
  }

  // Still acquiring: short grace, then progress decays.
  lock.grace += dt;
  lock.state = "ACQUIRING";
  if (lock.grace > graceMs / 1000) {
    lock.progress = Math.max(0, lock.progress - dt * 0.8);
    if (lock.progress <= 0) {
      lock.candidateId = null;
      lock.grace = 0;
      lock.state = "TRACKING";
    }
  }
  return lock;
}

export function lockStateLabel(state: LockData["state"]): string {
  switch (state) {
    case "ACQUIRING":
      return "ACQUIRING TARGET";
    case "LOCKED":
      return "TARGET LOCKED";
    case "LOST":
      return "TRACKING LOST";
    default:
      return "TRACKING";
  }
}
