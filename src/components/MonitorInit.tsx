"use client";

import { useEffect } from "react";
import { vertexMonitor } from "@/lib/vertexMonitor";

/** Mounts once in the root layout — wires global error/unhandledrejection capture. */
export function MonitorInit() {
  useEffect(() => {
    vertexMonitor.init();
  }, []);
  return null;
}
