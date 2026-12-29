"use client";

export default function TutorialPage() {
  return (
    <main className="container" style={{ padding: "40px 24px 80px", maxWidth: 760 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Tutorial</div>
      <h1 style={{ marginBottom: 20 }}>How to play</h1>

      <div className="stack" style={{ gap: 14 }}>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>1. Calibrate</div>
          <p className="muted">Put your head inside the outline in the camera preview and hold still for 1.5 seconds. GazeStrike saves your center pose. It stays on your device.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>2. Aim</div>
          <p className="muted">Turn and move your head. The reticle follows your head. In mouse mode, the mouse stands in for your head.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>3. Lock</div>
          <p className="muted">Move your head onto a target. The yellow brackets and cyan ring show lock progress. Keep steady until the ring closes.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>4. Fire</div>
          <p className="muted">With head tracking, the shot fires on lock. With mouse aim, press Space or click once locked. Firing before the lock counts as a miss.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>Controls</div>
          <p className="muted">Head tracking: hold on target, the shot fires on lock. Mouse aim: Space or click fires. P or Esc: pause.</p>
        </div>
      </div>
    </main>
  );
}
