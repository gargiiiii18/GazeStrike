"use client";

import Link from "next/link";
import { useHydrated } from "@/lib/store/useHydrated";
import { useStore, isMissionUnlocked } from "@/lib/store/useStore";
import { MODES, CAMPAIGN, ENVS } from "@/lib/engine/content";

export default function MissionsPage() {
  const hydrated = useHydrated();
  const progress = useStore((s) => s.progress);
  const missions = hydrated ? progress.missions : {};

  return (
    <main className="container" style={{ padding: "40px 24px 80px" }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Missions</div>
      <h1 style={{ marginBottom: 24 }}>Choose your mode</h1>

      <div className="grid grid-3" style={{ gap: 16, marginBottom: 40 }}>
        {MODES.filter((m) => m.id !== "campaign").map((m) => (
          <div className="panel" key={m.id}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 22, marginBottom: 6 }}>{m.name}</div>
            <div className="mono muted" style={{ fontSize: 11, marginBottom: 12 }}>{m.tagline}</div>
            <Link href={`/play?mode=${m.id}`} className="btn btn-primary btn-sm">Play</Link>
          </div>
        ))}
      </div>

      <h2 style={{ marginBottom: 12 }}>Campaign · 6 missions</h2>
      <div className="stack" style={{ gap: 10 }}>
        {CAMPAIGN.map((m, i) => {
          const unlocked = isMissionUnlocked(i, missions);
          const prog = missions[m.id];
          return (
            <div className="panel-flat" key={m.id} style={{ opacity: unlocked ? 1 : 0.5 }}>
              <div className="row-between" style={{ alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>
                    {i + 1}. {m.name}
                  </div>
                  <div className="mono muted" style={{ fontSize: 11, marginTop: 4 }}>{m.brief}</div>
                  <div className="mono muted" style={{ fontSize: 10, marginTop: 4 }}>
                    {ENVS[m.env]?.name} · objective: {m.objective}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ color: "var(--yellow)", fontSize: 12 }}>
                    {prog ? `${"★".repeat(prog.stars)}${"☆".repeat(3 - prog.stars)}` : "☆☆☆"}
                  </div>
                  <div className="mono muted" style={{ fontSize: 10, marginTop: 4 }}>
                    {prog?.completed ? "complete" : unlocked ? "unlocked" : "locked"}
                  </div>
                  {unlocked && (
                    <Link href={`/play?mode=campaign&mission=${m.id}&env=${m.env}`} className="btn btn-ghost btn-sm" style={{ marginTop: 8 }}>
                      Play
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
