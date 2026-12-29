"use client";

import { useEffect, useState } from "react";
import { useStore } from "./useStore";

/** True after the persisted store has read localStorage on the client. */
export function useHydrated(): boolean {
  const hasHydrated = useStore((s) => s.hasHydrated);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && hasHydrated;
}
