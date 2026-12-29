// Degree-2 polynomial regression for aim mapping.
// Features come from head position, roll and face size (see features.ts).
// Calibration samples: head features -> screen pixel point.

export const FEATURE_COUNT = 15;

/** [1, lx, ly, rx, ry, lx², ly², rx², ry², lx·ly, lx·rx, lx·ry, ly·rx, ly·ry, rx·ry] */
export function gazeFeatures(lx: number, ly: number, rx: number, ry: number): number[] {
  return [
    1,
    lx,
    ly,
    rx,
    ry,
    lx * lx,
    ly * ly,
    rx * rx,
    ry * ry,
    lx * ly,
    lx * rx,
    lx * ry,
    ly * rx,
    ly * ry,
    rx * ry,
  ];
}

/** Solve A x = b by Gaussian elimination with partial pivoting. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    if (pivot !== col) {
      const tmp = M[pivot];
      M[pivot] = M[col];
      M[col] = tmp;
    }
    const pv = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= pv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

/** Ridge regression: (XᵀX + λI) w = Xᵀy. The bias term is not penalised. */
export function fitRidge(X: number[][], y: number[], lambda = 0.01): number[] {
  const n = X.length;
  const d = X[0]?.length ?? FEATURE_COUNT;
  const XtX: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const Xty: number[] = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    const f = X[i];
    const yi = y[i];
    for (let a = 0; a < d; a++) {
      Xty[a] += f[a] * yi;
      for (let b = a; b < d; b++) XtX[a][b] += f[a] * f[b];
    }
  }
  for (let a = 0; a < d; a++) {
    for (let b = 0; b < a; b++) XtX[a][b] = XtX[b][a];
    if (a > 0) XtX[a][a] += lambda * n;
  }
  const w = solveLinear(XtX, Xty);
  return w ?? new Array<number>(d).fill(0);
}

export function predict(w: number[], f: number[]): number {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += w[i] * f[i];
  return s;
}

export interface CalibrationSample {
  features: number[];
  sx: number;
  sy: number;
  point: number;
}

export interface PointError {
  index: number;
  x: number;
  y: number;
  error: number;
}

export type QualityGrade = "Good" | "Fair" | "Poor";

export interface CalibrationModel {
  version: 2;
  type: "poly2";
  wx: number[];
  wy: number[];
  screenW: number;
  screenH: number;
  createdAt: string;
  quality: {
    grade: QualityGrade;
    meanError: number;
    maxError: number;
    points: PointError[];
    goodLimit: number;
    fairLimit: number;
  };
}

export function gradeForError(meanError: number, screenW: number): QualityGrade {
  const scale = screenW / 1920;
  const good = 60 * scale;
  const fair = 120 * scale;
  if (meanError < good) return "Good";
  if (meanError <= fair) return "Fair";
  return "Poor";
}

/**
 * Fit the final model on all samples and estimate quality with
 * leave-one-point-out cross validation (no sample tests on itself).
 */
export function fitCalibration(
  samples: CalibrationSample[],
  screenW: number,
  screenH: number,
  pointPositions: { x: number; y: number }[],
  lambda = 0.01
): CalibrationModel {
  const X = samples.map((s) => s.features);
  const ysx = samples.map((s) => s.sx);
  const ysy = samples.map((s) => s.sy);
  const wx = fitRidge(X, ysx, lambda);
  const wy = fitRidge(X, ysy, lambda);

  if (X.length === 0) {
    return {
      version: 2,
      type: "poly2",
      wx,
      wy,
      screenW,
      screenH,
      createdAt: new Date().toISOString(),
      quality: { grade: "Poor", meanError: 0, maxError: 0, points: [], goodLimit: 60, fairLimit: 120 },
    };
  }

  const points: PointError[] = [];
  let totalErr = 0;
  let totalN = 0;
  const groupIds = Array.from(new Set(samples.map((s) => s.point))).sort((a, b) => a - b);

  for (const g of groupIds) {
    const trainIdx: number[] = [];
    const testIdx: number[] = [];
    samples.forEach((s, i) => (s.point === g ? testIdx : trainIdx).push(i));
    const pos = pointPositions[g] ?? { x: screenW / 2, y: screenH / 2 };
    let err = 0;
    if (trainIdx.length >= 12 && testIdx.length > 0) {
      const wgx = fitRidge(trainIdx.map((i) => X[i]), trainIdx.map((i) => ysx[i]), lambda);
      const wgy = fitRidge(trainIdx.map((i) => X[i]), trainIdx.map((i) => ysy[i]), lambda);
      for (const i of testIdx) {
        const px = predict(wgx, X[i]);
        const py = predict(wgy, X[i]);
        err += Math.hypot(px - ysx[i], py - ysy[i]);
      }
      err /= testIdx.length;
    } else {
      // Not enough data to hold out: approximate with pixel distance to the point target.
      for (const i of testIdx) err += Math.hypot(pos.x - ysx[i], pos.y - ysy[i]);
      err /= Math.max(1, testIdx.length);
    }
    points.push({ index: g, x: pos.x, y: pos.y, error: err });
    totalErr += err * testIdx.length;
    totalN += testIdx.length;
  }

  const meanError = totalN > 0 ? totalErr / totalN : 0;
  const maxError = points.reduce((m, p) => Math.max(m, p.error), 0);
  const scale = screenW / 1920;
  return {
    version: 2,
    type: "poly2",
    wx,
    wy,
    screenW,
    screenH,
    createdAt: new Date().toISOString(),
    quality: {
      grade: gradeForError(meanError, screenW),
      meanError,
      maxError,
      points,
      goodLimit: 60 * scale,
      fairLimit: 120 * scale,
    },
  };
}
