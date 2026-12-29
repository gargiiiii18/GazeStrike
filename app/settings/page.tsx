"use client";

import { useHydrated } from "@/lib/store/useHydrated";
import { useStore, isAircraftUnlocked } from "@/lib/store/useStore";
import { AIRCRAFT } from "@/lib/engine/content";

export default function SettingsPage() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const progress = useStore((s) => s.progress);
  const setSetting = useStore((s) => s.setSetting);
  const resetSettings = useStore((s) => s.resetSettings);
  const resetProgress = useStore((s) => s.resetProgress);

  const xp = hydrated ? progress.xp : 0;

  const field = (label: string, children: React.ReactNode) => (
    <div className="panel-flat" style={{ marginBottom: 10 }}>
      <div className="row-between" style={{ alignItems: "center", gap: 12 }}>
        <span className="mono" style={{ fontSize: 12 }}>{label}</span>
        {children}
      </div>
    </div>
  );

  return (
    <main className="container" style={{ padding: "40px 24px 80px", maxWidth: 720 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Settings</div>
      <h1 style={{ marginBottom: 24 }}>Configuration</h1>

      {field("Aim source", (
        <select value={settings.aimSource} onChange={(e) => setSetting("aimSource", e.target.value as any)} style={selectStyle}>
          <option value="gaze">Head tracking (camera)</option>
          <option value="mouse">Mouse</option>
        </select>
      ))}
      {field("Smoothing", (
        <select value={settings.smoothing} onChange={(e) => setSetting("smoothing", e.target.value as any)} style={selectStyle}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      ))}
      {field("Quality", (
        <select value={settings.quality} onChange={(e) => setSetting("quality", e.target.value as any)} style={selectStyle}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      ))}
      {field("Auto fire", (
        <input type="checkbox" checked={settings.autoFire} onChange={(e) => setSetting("autoFire", e.target.checked)} />
      ))}
      {field("Sound", (
        <input type="checkbox" checked={settings.sound} onChange={(e) => setSetting("sound", e.target.checked)} />
      ))}
      {field("Volume", (
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => setSetting("volume", Number(e.target.value))} />
      ))}
      {field("Camera sway", (
        <input type="checkbox" checked={settings.cameraSway} onChange={(e) => setSetting("cameraSway", e.target.checked)} />
      ))}
      {field("Reduced motion", (
        <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => setSetting("reducedMotion", e.target.checked)} />
      ))}
      {field("Colorblind palette", (
        <input type="checkbox" checked={settings.colorblind} onChange={(e) => setSetting("colorblind", e.target.checked)} />
      ))}
      {field("HUD scale", (
        <input type="range" min={0.8} max={1.4} step={0.1} value={settings.hudScale} onChange={(e) => setSetting("hudScale", Number(e.target.value))} />
      ))}
      {field("Aircraft", (
        <select value={settings.aircraftId} onChange={(e) => setSetting("aircraftId", e.target.value)} style={selectStyle}>
          {AIRCRAFT.map((a) => (
            <option key={a.id} value={a.id} disabled={!isAircraftUnlocked(a.id, xp)}>
              {a.name}{isAircraftUnlocked(a.id, xp) ? "" : " (locked)"}
            </option>
          ))}
        </select>
      ))}

      <div className="overlay-actions" style={{ marginTop: 20 }}>
        <button className="btn btn-ghost" onClick={resetSettings}>Reset settings</button>
        <button className="btn btn-ghost" onClick={() => { if (confirm("Reset all progress?")) resetProgress(); }} style={{ color: "var(--red)" }}>Reset progress</button>
        <a className="btn btn-ghost" href="/calibration">Recalibrate</a>
      </div>
    </main>
  );
}

const selectStyle: React.CSSProperties = {
  background: "rgba(6,11,24,0.9)",
  color: "var(--text)",
  border: "1px solid var(--line)",
  borderRadius: 6,
  padding: "6px 8px",
  fontFamily: "var(--font-mono)",
  fontSize: 12,
};
