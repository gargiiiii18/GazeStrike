import { describe, it, expect } from "vitest";
import { initialLock, stepLock, lockStateLabel } from "@/lib/engine/lock";

const target = (overrides: Partial<Parameters<typeof stepLock>[4][number]> = {}) => ({
  id: 1,
  x: 100,
  y: 100,
  radius: 40,
  lockTime: 0.5,
  alive: true,
  lockable: true,
  ...overrides,
});

describe("lock state machine", () => {
  it("starts in TRACKING", () => {
    expect(initialLock().state).toBe("TRACKING");
  });

  it("becomes LOST when aim invalid", () => {
    const next = stepLock(initialLock(), false, 0, 0, [target()], 0.1, 300);
    expect(next.state).toBe("LOST");
  });

  it("acquires when gaze on target", () => {
    const next = stepLock(initialLock(), true, 100, 100, [target()], 0.1, 300);
    expect(next.state).toBe("ACQUIRING");
    expect(next.candidateId).toBe(1);
    expect(next.progress).toBeGreaterThan(0);
  });

  it("locks after enough time", () => {
    let lock = initialLock();
    for (let i = 0; i < 10; i++) {
      lock = stepLock(lock, true, 100, 100, [target()], 0.1, 300);
    }
    expect(lock.state).toBe("LOCKED");
  });

  it("label mapping", () => {
    expect(lockStateLabel("LOCKED")).toBe("TARGET LOCKED");
    expect(lockStateLabel("TRACKING")).toBe("TRACKING");
  });
});
