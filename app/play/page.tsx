import { Suspense } from "react";
import PlayClient from "@/components/PlayClient";

export const metadata = {
  title: "PilotSight — Sortie",
};

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="play-root">
          <div className="overlay">
            <div className="overlay-card" style={{ textAlign: "center" }}>
              <div className="eyebrow">PilotSight</div>
              <h2>Loading cockpit…</h2>
            </div>
          </div>
        </div>
      }
    >
      <PlayClient />
    </Suspense>
  );
}
