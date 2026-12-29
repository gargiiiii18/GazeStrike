"use client";

import { useHydrated } from "@/lib/store/useHydrated";
import { useStore } from "@/lib/store/useStore";
import { MODES, CAMPAIGN } from "@/lib/engine/content";

export default function LeaderboardPage() {
  const hydrated = useHydrated();
  const progress = useStore((s) => s.progress);
  const bestMap = hydrated ? progress.best : {};

  const rows: { key: string; label: string; score: number }[] = [];
  MODES.forEach((m) => {
    if (m.id !== "campaign") rows.push({ key: m.id, label: m.name, score: bestMap[m.id] ?? 0 });
  });
  CAMPAIGN.forEach((m) => {
    rows.push({ key: `campaign:${m.id}`, label: `Campaign · ${m.name}`, score: bestMap[`campaign:${m.id}`] ?? 0 });
  });
  rows.sort((a, b) => b.score - a.score);

  return (
    <main className="container" style={{ padding: "40px 24px 80px" }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Leaderboard</div>
      <h1 style={{ marginBottom: 8 }}>Local bests</h1>
      <p className="muted" style={{ marginBottom: 24 }}>Scores are stored in this browser. No server, no accounts.</p>
      <div className="panel">
        <div className="row-between" style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted)", marginBottom: 10 }}>
          <span>RANK / MODE</span>
          <span>SCORE</span>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          {rows.map((r, i) => (
            <div className="row-between" key={r.key}>
              <span className="mono" style={{ fontSize: 12 }}>{i + 1}. {r.label}</span>
              <span className="mono" style={{ color: "var(--cyan)" }}>{r.score}</span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
