"use client";

import { useHydrated } from "@/lib/store/useHydrated";
import { useStore, isAircraftUnlocked } from "@/lib/store/useStore";
import { AIRCRAFT, getAircraft } from "@/lib/engine/content";

export default function HangarPage() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const progress = useStore((s) => s.progress);
  const xp = hydrated ? progress.xp : 0;
  const equip = useStore((s) => s.equipAircraft);

  return (
    <main className="container" style={{ padding: "40px 24px 80px" }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Hangar</div>
      <h1 style={{ marginBottom: 24 }}>Aircraft</h1>
      <div className="grid grid-2" style={{ gap: 16 }}>
        {AIRCRAFT.map((a) => {
          const unlocked = isAircraftUnlocked(a.id, xp);
          const equipped = settings.aircraftId === a.id;
          return (
            <div className="panel" key={a.id} style={{ opacity: unlocked ? 1 : 0.5, borderColor: equipped ? a.color : undefined }}>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 22, color: a.color }}>{a.name}</div>
                {equipped && <span className="mono" style={{ color: "var(--green)", fontSize: 11 }}>EQUIPPED</span>}
              </div>
              <div className="mono muted" style={{ fontSize: 11, marginBottom: 12 }}>{a.tagline}</div>
              <div className="grid grid-2" style={{ gap: 6, marginBottom: 12 }}>
                <div className="kv"><span>Hull</span><b>{a.hull}</b></div>
                <div className="kv"><span>Shield</span><b>{a.shield}</b></div>
                <div className="kv"><span>Damage</span><b>{a.damage}x</b></div>
                <div className="kv"><span>Cooling</span><b>{a.cooling}</b></div>
                <div className="kv"><span>Retention</span><b>{a.retentionMs} ms</b></div>
                <div className="kv"><span>Unlock XP</span><b>{a.unlockXp}</b></div>
              </div>
              {unlocked ? (
                <button
                  className={equipped ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm"}
                  onClick={() => equip(a.id)}
                  disabled={equipped}
                >
                  {equipped ? "Equipped" : "Equip"}
                </button>
              ) : (
                <div className="mono muted" style={{ fontSize: 11 }}>Locked · need {a.unlockXp} XP</div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mono muted" style={{ fontSize: 11, marginTop: 20 }}>
        Equipped: {getAircraft(settings.aircraftId).name}
      </p>
    </main>
  );
}
