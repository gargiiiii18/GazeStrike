"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { AIRCRAFT, MODES, RANKS, CAMPAIGN } from "@/lib/engine/content";
import { bestKey, useStore } from "@/lib/store/useStore";
import { useHydrated } from "@/lib/store/useHydrated";
import { EyeMark } from "@/components/SiteNav";

const HeroScene = dynamic(() => import("@/components/HeroScene"), {
  ssr: false,
  loading: () => <div className="hero-canvas" />,
});

const STEPS = [
  {
    n: "01",
    title: "Calibrate",
    text: "Put your head inside the outline for 1.5 seconds. PilotSight saves your center pose. It stays on your device.",
  },
  {
    n: "02",
    title: "Track",
    text: "MediaPipe reads head landmarks in your browser. A One Euro filter smooths the signal. Cameras off the second you leave.",
  },
  {
    n: "03",
    title: "Lock & Fire",
    text: "Hold your head on a target until the ring fills cyan. Head tracking fires on lock. Mouse aim fires with Space or click.",
  },
];

const MODE_ENV: Record<string, string> = {
  dogfight: "Dawn Patrol",
  survival: "Storm Front",
  boss: "Orbital Dusk",
  training: "Dawn Patrol",
  campaign: "6 missions, 5 environments",
};

export default function LandingPage() {
  const hydrated = useHydrated();
  const best = useStore((s) => s.progress.best);
  const xp = useStore((s) => s.progress.xp);
  const recent = useStore((s) => s.progress.recent);
  const rank = RANKS.filter((r) => xp >= r.xp).slice(-1)[0] ?? RANKS[0];

  return (
    <main>
      <section className="hero">
        <HeroScene />
        <div className="hero-inner">
          <div className="eyebrow">Head-controlled aerial combat</div>
          <h1>
            Your head <span>is the weapon.</span>
          </h1>
          <p className="lead">
            PilotSight is a browser dogfighting game. Point your head at an enemy until the lock ring closes, then fire. Calibrate in under a
            minute and fly in a 3D cockpit. No install. Video stays on your device.
          </p>
          <div className="hero-actions">
            <Link href="/play" className="btn btn-primary">
              Play Now
            </Link>
            <a href="#how-it-works" className="btn btn-ghost">
              See How It Works
            </a>
          </div>
          <div className="hero-note">Mouse aim works without a camera. Head tracking needs a webcam and a 2 second head alignment.</div>
        </div>
      </section>

      <div className="strip" aria-label="Key numbers">
        <div>
          <strong>5</strong>
          <span>Game modes</span>
        </div>
        <div>
          <strong>6</strong>
          <span>Enemy types + boss</span>
        </div>
        <div>
          <strong>1-STEP</strong>
          <span>Head alignment</span>
        </div>
        <div>
          <strong>0</strong>
          <span>Video bytes uploaded</span>
        </div>
      </div>

      <section className="section" id="how-it-works">
        <div className="section-head">
          <div className="eyebrow">How it works</div>
          <h2>Calibrate. Track. Lock and fire.</h2>
          <p>The core skill is a steady head. Smooth tracking gives fast locks and clean shots. Jumpy head moves break them.</p>
        </div>
        <div className="grid grid-3">
          {STEPS.map((s) => (
            <article className="panel feature-card fade-up" key={s.n}>
              <div className="feature-num">{s.n}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section" id="modes">
        <div className="section-head">
          <div className="eyebrow">Game modes</div>
          <h2>Five ways to fly.</h2>
          <p>Every mode works with head tracking or mouse aim. All progress saves in this browser — no account needed.</p>
        </div>
        <div className="grid grid-5">
          {MODES.map((m) => {
            const key = bestKey(m.id, m.id === "campaign" ? "m1" : undefined);
            const b = hydrated ? best[key] : undefined;
            return (
              <article className="panel mode-card" key={m.id}>
                <span className="tagline">{m.tagline}</span>
                <h3>{m.name}</h3>
                <p>{m.description}</p>
                <div className="mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                  {MODE_ENV[m.id]}
                </div>
                {b ? <div className="mono" style={{ fontSize: 12, color: "var(--yellow)" }}>BEST {b.toLocaleString()}</div> : null}
                <div className="card-actions">
                  <Link href={`/play?mode=${m.id}`} className="btn btn-ghost btn-sm">
                    Launch
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" id="head-aim">
        <div className="split">
          <div className="panel">
            <div className="eyebrow">Your head is the joystick</div>
            <h2 style={{ marginBottom: 14 }}>Aim with your head. Confirm with a key.</h2>
            <p>
              Pointing at an enemy does not destroy it. Your head aim fills a lock ring around the target. When the ring snaps shut,
              the reticle turns cyan and the lock tone plays. With head tracking the shot fires on lock.
            </p>
            <p>
              Each enemy type resists for a different time. Scouts lock fastest and Heavy Bombers slowest. Head tracking makes every
              lock faster. Interceptors break away when a lock starts. Jammers add noise to the HUD until you destroy them.
            </p>
            <p>
              No webcam? Choose mouse aim. It feeds the same lock system, so every mode and mission stays playable.
            </p>
          </div>
          <div className="panel">
            <div className="eyebrow">Privacy</div>
            <h2 style={{ marginBottom: 14 }}>Video stays on your device.</h2>
            <ul>
              <li>Head and face landmarks are read in the browser with MediaPipe.</li>
              <li>No frames, images or recordings are sent anywhere.</li>
              <li>The camera stops when you pause, leave the game or hide the tab.</li>
              <li>Calibration is saved only in this browser, tied to this screen size.</li>
              <li>Scores and progress are stored locally in this phase.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="section" id="progression">
        <div className="section-head">
          <div className="eyebrow">Progression teaser</div>
          <h2>Ranks, aircraft and credits.</h2>
          <p>
            Every sortie adds XP and credits. Unlock new airframes as your XP grows. Higher ranks need steady play, not luck.
          </p>
        </div>
        <div className="panel">
          <div className="row-between">
            <h3>Ranks</h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--muted)" }}>
              YOUR RANK: {hydrated ? rank.name.toUpperCase() : "CADET"}
            </span>
          </div>
          <div className="rank-row">
            {RANKS.map((r) => (
              <div className="rank-pill" key={r.name}>
                <strong>{r.name}</strong>
                <span>{r.xp.toLocaleString()} XP</span>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-4" style={{ marginTop: 18 }}>
          {AIRCRAFT.map((a) => (
            <article className="panel aircraft-card" key={a.id}>
              <div className="aircraft-visual" style={{ color: a.color }}>
                {a.name}
              </div>
              <h3>{a.name}</h3>
              <p className="muted" style={{ fontSize: 15 }}>
                {a.tagline}
              </p>
              <div className="mono" style={{ fontSize: 11, color: a.unlockXp === 0 ? "var(--green)" : "var(--yellow)" }}>
                {a.unlockXp === 0 ? "STARTER AIRFRAME" : `UNLOCKS AT ${a.unlockXp.toLocaleString()} XP`}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section" id="leaderboard">
        <div className="grid grid-2">
          <div className="panel">
            <div className="eyebrow">Leaderboard teaser</div>
            <h2 style={{ marginBottom: 12 }}>Your best runs live here.</h2>
            {hydrated && recent.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th>Score</th>
                    <th>Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.slice(0, 5).map((r) => (
                    <tr key={r.id}>
                      <td>{r.mode === "campaign" ? `Campaign · ${r.missionName ?? ""}` : r.mode}</td>
                      <td className="num">{r.score.toLocaleString()}</td>
                      <td className="num">{Math.round(r.accuracy)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="muted">
                No runs yet. Fly your first sortie and your best scores appear here and on the leaderboard page. Global rankings
                arrive with accounts in Phase 5.
              </p>
            )}
            <div style={{ marginTop: 16 }}>
              <Link href="/leaderboard" className="btn btn-ghost btn-sm">
                Open Leaderboard
              </Link>
            </div>
          </div>
          <div className="panel">
            <div className="eyebrow">Campaign</div>
            <h2 style={{ marginBottom: 12 }}>Operation First Light</h2>
            <p className="muted" style={{ marginBottom: 12 }}>
              Six linked missions from a warm-up flight over dawn clouds to the Leviathan boss above orbit. Each mission rates
              your run with up to three stars.
            </p>
            <div className="stack" style={{ gap: 8 }}>
              {CAMPAIGN.map((m) => (
                <div className="kv" key={m.id}>
                  <span>
                    {m.index + 1}. {m.name}
                  </span>
                  <b>{m.threat}</b>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 16 }}>
              <Link href="/missions" className="btn btn-ghost btn-sm">
                View Missions
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-inner">
          <div className="row">
            <EyeMark size={20} />
            <span>PILOTSIGHT — head-controlled aerial combat. Phases 1–4 release.</span>
          </div>
          <div className="row wrap" style={{ gap: 18 }}>
            <Link href="/tutorial">Tutorial</Link>
            <Link href="/calibration">Calibration</Link>
            <Link href="/settings">Settings</Link>
            <span>Privacy: all webcam processing stays in your browser.</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
