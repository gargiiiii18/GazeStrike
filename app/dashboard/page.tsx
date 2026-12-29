"use client";

import Link from "next/link";
import { useHydrated } from "@/lib/store/useHydrated";
import { useStore, rankInfo } from "@/lib/store/useStore";
import { MODES } from "@/lib/engine/content";

export default function DashboardPage() {
  const hydrated = useHydrated();
  const progress = useStore((s) => s.progress);
  const xp = hydrated ? progress.xp : 0;
  const credits = hydrated ? progress.credits : 0;
  const rank = rankInfo(xp);
  const recent = hydrated ? progress.recent : [];

  return (
    <main className="container" style={{ padding: "40px 24px 80px" }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Dashboard</div>
      <h1 style={{ marginBottom: 24 }}>Pilot record</h1>

      <div className="grid grid-3" style={{ gap: 16, marginBottom: 32 }}>
        <div className="panel">
          <div className="mono muted" style={{ fontSize: 10, letterSpacing: "0.16em" }}>RANK</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 34, color: "var(--cyan)" }}>{rank.name}</div>
          <div className="mono muted" style={{ fontSize: 11 }}>{xp} XP · {credits} credits</div>
        </div>
        <div className="panel">
          <div className="mono muted" style={{ fontSize: 10, letterSpacing: "0.16em" }}>RUNS</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 34 }}>{recent.length}</div>
          <div className="mono muted" style={{ fontSize: 11 }}>recent runs stored</div>
        </div>
        <div className="panel">
          <div className="mono muted" style={{ fontSize: 10, letterSpacing: "0.16em" }}>BESTS</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 34 }}>{Object.keys(progress.best).length}</div>
          <div className="mono muted" style={{ fontSize: 11 }}>modes / missions</div>
        </div>
      </div>

      <h2 style={{ marginBottom: 12 }}>Mode bests</h2>
      <div className="grid grid-2" style={{ gap: 12, marginBottom: 32 }}>
        {MODES.map((m) => (
          <div className="panel-flat" key={m.id}>
            <div className="row-between">
              <span style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>{m.name}</span>
              <span className="mono" style={{ color: "var(--cyan)" }}>{progress.best[m.id] ?? 0}</span>
            </div>
            <div className="mono muted" style={{ fontSize: 11, marginTop: 4 }}>{m.tagline}</div>
          </div>
        ))}
      </div>

      <h2 style={{ marginBottom: 12 }}>Recent runs</h2>
      {recent.length === 0 ? (
        <div className="panel-flat">
          <p className="muted">No runs yet. <Link href="/play" className="mono" style={{ color: "var(--cyan)" }}>Play now</Link>.</p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {recent.map((r) => (
            <div className="panel-flat" key={r.id}>
              <div className="row-between">
                <span className="mono" style={{ fontSize: 12 }}>{r.mode === "campaign" ? `Campaign · ${r.missionName}` : r.mode.toUpperCase()}</span>
                <span className="mono" style={{ color: "var(--cyan)" }}>{r.score}</span>
              </div>
              <div className="mono muted" style={{ fontSize: 10, marginTop: 4 }}>
                {r.outcome} · acc {Math.round(r.accuracy)}% · kills {r.kills} · {r.date}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
