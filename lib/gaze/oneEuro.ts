// One Euro filter: low jitter with low lag. Time unit is seconds.

function smoothingFactor(dt: number, cutoff: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

export class LowPassFilter {
  private y: number | null = null;
  private s: number | null = null;

  filter(value: number, alpha: number): number {
    if (this.s === null || this.y === null) {
      this.s = value;
    } else {
      this.s = alpha * value + (1 - alpha) * this.s;
    }
    this.y = value;
    return this.s;
  }

  get last(): number {
    return this.s ?? 0;
  }

  reset(): void {
    this.y = null;
    this.s = null;
  }
}

export class OneEuroFilter {
  private xf = new LowPassFilter();
  private dxf = new LowPassFilter();
  private lastTime: number | null = null;
  private lastValue: number | null = null;

  constructor(
    public minCutoff = 1.2,
    public beta = 0.03,
    public dCutoff = 1.0
  ) {}

  reset(): void {
    this.xf.reset();
    this.dxf.reset();
    this.lastTime = null;
    this.lastValue = null;
  }

  filter(value: number, timestamp: number): number {
    let dt = this.lastTime === null ? 1 / 30 : timestamp - this.lastTime;
    if (!(dt > 0)) dt = 1 / 30;
    this.lastTime = timestamp;

    const dx = this.lastValue === null ? 0 : (value - this.lastValue) / dt;
    const edx = this.dxf.filter(dx, smoothingFactor(dt, this.dCutoff));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xf.filter(value, smoothingFactor(dt, cutoff));
    this.lastValue = value;
    return out;
  }
}

export function smoothingParams(level: "low" | "medium" | "high"): { minCutoff: number; beta: number } {
  if (level === "low") return { minCutoff: 3.0, beta: 0.14 };
  if (level === "high") return { minCutoff: 1.0, beta: 0.03 };
  return { minCutoff: 2.0, beta: 0.08 };
}
