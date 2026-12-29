"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { rankInfo, useStore } from "@/lib/store/useStore";
import { useHydrated } from "@/lib/store/useHydrated";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/missions", label: "Missions" },
  { href: "/hangar", label: "Hangar" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/calibration", label: "Calibrate" },
  { href: "/settings", label: "Settings" },
];

export function EyeMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="12.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="16" r="6.5" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
      <path d="M16 1.5v6M16 24.5v6M1.5 16h6M24.5 16h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function SiteNav() {
  const pathname = usePathname() ?? "/";
  const hydrated = useHydrated();
  const xp = useStore((s) => s.progress.xp);
  const rank = rankInfo(xp);
  const shownXp = hydrated ? xp : 0;
  const shownRank = hydrated ? rank.name : "Cadet";

  return (
    <nav className="nav" aria-label="Main navigation">
      <Link href="/" className="brand" aria-label="PilotSight home">
        <EyeMark />
        PILOTSIGHT
      </Link>
      <div className="nav-links">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={pathname === l.href ? "active" : ""}>
            {l.label}
          </Link>
        ))}
      </div>
      <Link href="/play" className="btn btn-primary btn-sm">
        Play Now
      </Link>
      <Link href="/dashboard" className="profile-chip" aria-label="Profile">
        <span>
          <span className="rank">{shownRank}</span>
          <br />
          <span className="xp">{shownXp} XP</span>
        </span>
      </Link>
    </nav>
  );
}
