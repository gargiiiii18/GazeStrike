"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteNav } from "./SiteNav";

/** Shows the site navigation on normal pages. Game and calibration are full-screen. */
export function Chrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const fullscreen = pathname.startsWith("/play") || pathname.startsWith("/calibration");
  if (fullscreen) return <>{children}</>;
  return (
    <>
      <SiteNav />
      {children}
    </>
  );
}
