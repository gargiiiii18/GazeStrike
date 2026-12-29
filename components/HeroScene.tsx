"use client";

import { useEffect, useRef, useState } from "react";

type Mode = "loading" | "3d" | "2d";

/**
 * Landing hero canvas. Loads the Three.js hero on demand and falls back to a 2D
 * canvas animation when WebGL2 is missing or slow. The reticle follows the pointer.
 */
export default function HeroScene() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("loading");

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      let started = false;
      try {
        const { webglAvailable } = await import("@/lib/three/ThreeView");
        if (webglAvailable() && canvasRef.current && wrapRef.current) {
          const { startHero3D } = await import("@/lib/three/heroScene");
          if (!cancelled) {
            cleanup = startHero3D(canvasRef.current, wrapRef.current);
            setMode("3d");
            started = true;
          }
        }
      } catch {
        started = false;
      }
      if (!started && !cancelled && canvasRef.current && wrapRef.current) {
        try {
          const { startHero2D } = await import("@/lib/three/heroScene");
          cleanup = startHero2D(canvasRef.current, wrapRef.current);
          setMode("2d");
        } catch {
          setMode("2d");
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const reticle = reticleRef.current;
    if (!wrap || !reticle) return;
    const onMove = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      reticle.style.left = `${e.clientX - rect.left}px`;
      reticle.style.top = `${e.clientY - rect.top}px`;
      reticle.classList.add("on");
    };
    const onLeave = () => reticle.classList.remove("on");
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerleave", onLeave);
    return () => {
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <>
      <div className="hero-canvas" ref={wrapRef}>
        <canvas ref={canvasRef} aria-hidden="true" />
        <div className="hero-reticle" ref={reticleRef} aria-hidden="true" />
      </div>
      <span className="sr-only" style={{ position: "absolute", left: -9999 }}>
        {mode === "2d" ? "2D hero animation" : "3D hero scene"}
      </span>
    </>
  );
}
