"use client";

import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="container" style={{ padding: "40px 24px 80px", maxWidth: 600 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Account</div>
      <h1 style={{ marginBottom: 16 }}>Guest mode</h1>
      <p className="muted" style={{ marginBottom: 20 }}>
        PilotSight runs entirely in your browser. There is no account and no server. Your progress, calibration and settings are saved
        in this browser under the key pilotsight-v1.
      </p>
      <Link href="/dashboard" className="btn btn-primary">Go to dashboard</Link>
    </main>
  );
}
