"use client";

import Link from "next/link";
import { useHydrated } from "@/lib/store/useHydrated";
import { useStore } from "@/lib/store/useStore";

export default function ResultsPage() {
  const hydrated = useHydrated();
  const result = useStore((s) => (hydrated ? s.progress.lastResult : null));

  if (!result) {
    return (
      <main className="container" style={{ padding: "40px 24px 80px" }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>Results</div>
        <h1 style={{ marginBottom: 16 }}>No run yet</h1>
        <p className="muted" style={{ marginBottom: 20 }}>Play a mode to see your results here.</p>
        <Link href="/play" className="btn btn-primary">Play now</Link>
      </main>
    );
  }

  const stat = (label: string, value: string | number) => (
    <div className="panel-flat">
      <div className="mono muted" style={{ fontSize: 10, letterSpacing: "0.14em" }}>{label}</div>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 22, color: "var(--cyan)" }}>{value}</div>
    </div>
  );

  return (
    <main className="container" style={{ padding: "40px 24px 80px" }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Results</div>
      <h1 style={{ marginBottom: 4 }}>{result.title}</h1>
      <p className="muted" style={{ marginBottom: 20 }}>{result.reason}</p>

      <div className="grid grid-3" style={{ gap: 12, marginBottom: 24 }}>
        {stat("Score", result.score)}
        {stat("XP", result.xp)}
        {stat("Accuracy", `${Math.round(result.accuracy)}%`)}
        {stat("Kills", result.kills)}
        {stat("Shots", result.shots)}
        {stat("Hits", result.hits)}
        {stat("Locks", `${result.locksCompleted}/${result.lockAttempts}`)}
        {stat("Avg lock", `${Math.round(result.avgLockMs)} ms`)}
        {stat("Avg reaction", `${Math.round(result.avgReactionMs)} ms`)}
        {stat("Hull left", `${Math.round(result.hullRemaining)}/${result.hullMax}`)}
        {stat("Time", `${result.time.toFixed(1)} s`)}
        {stat("Stars", `${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)}`)}
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 6 }}>Coach</div>
        <p className="muted">{result.coach}</p>
      </div>

      <div className="overlay-actions">
        <Link href={`/play?mode=${result.mode}${result.missionId ? `&mission=${result.missionId}` : ""}`} className="btn btn-primary">Retry</Link>
        <Link href="/dashboard" className="btn btn-ghost">Dashboard</Link>
        <Link href="/missions" className="btn btn-ghost">Missions</Link>
      </div>
    </main>
  );
}
