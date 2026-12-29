"use client";

export default function TutorialPage() {
  return (
    <main className="container" style={{ padding: "40px 24px 80px", maxWidth: 760 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Tutorial</div>
      <h1 style={{ marginBottom: 20 }}>How to play</h1>

      <div className="stack" style={{ gap: 14 }}>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>1. Calibrate</div>
          <p className="muted">Point your head at 9 dots on screen. PilotSight learns how your head maps to this screen. It stays on your device.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>2. Aim</div>
          <p className="muted">Turn and move your head. The reticle follows your head. In mouse mode, the mouse stands in for your head.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>3. Lock</div>
          <p className="muted">Hold your head on a target. The yellow brackets and cyan ring show lock progress. Keep steady until the ring closes.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>4. Fire</div>
          <p className="muted">Press Space or click once locked. Firing early counts as a miss. Auto-fire can fire for you.</p>
        </div>
        <div className="panel-flat">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 18, marginBottom: 6 }}>Controls</div>
          <p className="muted">Space / click: fire. P or Esc: pause. Mouse works in every mode.</p>
        </div>
      </div>
    </main>
  );
}
