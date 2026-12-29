import { describe, it, expect } from "vitest";
import { gazeFeatures, fitRidge, predict, fitCalibration } from "@/lib/gaze/regression";

describe("regression", () => {
  it("gazeFeatures length is 15", () => {
    expect(gazeFeatures(0.1, 0.2, 0.3, 0.4).length).toBe(15);
  });

  it("fitRidge + predict recovers linear mapping", () => {
    const X: number[][] = [];
    const y: number[] = [];
    for (let i = 0; i < 20; i++) {
      const v = i / 19;
      X.push(gazeFeatures(v, v * 0.5, v, v * 0.5));
      y.push(v * 100 + 5);
    }
    const w = fitRidge(X, y);
    const pred = predict(w, gazeFeatures(0.5, 0.25, 0.5, 0.25));
    expect(Math.abs(pred - 55)).toBeLessThan(10);
  });

  it("fitCalibration produces model with grade", () => {
    const samples = [];
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 10; j++) {
        const f = gazeFeatures(0.2 + i * 0.08, 0.2 + i * 0.08, 0.2 + i * 0.08, 0.2 + i * 0.08);
        samples.push({ features: f, sx: (i % 3) * 400 + 200, sy: Math.floor(i / 3) * 300 + 150, point: i });
      }
    }
    const positions = [];
    for (let i = 0; i < 9; i++) positions.push({ x: (i % 3) * 400 + 200, y: Math.floor(i / 3) * 300 + 150 });
    const m = fitCalibration(samples, 1280, 720, positions);
    expect(m.wx.length).toBe(15);
    expect(["Good", "Fair", "Poor"]).toContain(m.quality.grade);
  });
});
