"use client";

import { useEffect } from "react";

/** Registers public/sw.js, which only shows an offline page when there's no connection. Production only. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
