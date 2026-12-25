"use client";

import { useEffect } from "react";

/** Register shell service worker when supported. */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "development" && window.location.hostname === "localhost") {
      // still allow local PWA testing
    }
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* ignore */
    });
  }, []);
  return null;
}
