"use client";

/** PWA install helpers — captures beforeinstallprompt and exposes platform info. */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function setPwaInstallPrompt(e: BeforeInstallPromptEvent | null) {
  deferredPrompt = e;
  notify();
}

export function getPwaInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function onPwaInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export type PwaPlatform = "ios" | "android" | "desktop" | "other";

export function detectPwaPlatform(): PwaPlatform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari legacy
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  return detectPwaPlatform() === "ios";
}

/** True when the browser can show a native install prompt right now. */
export function canNativeInstall(): boolean {
  return deferredPrompt !== null && !isStandaloneDisplay();
}

export type InstallResult = "accepted" | "dismissed" | "unavailable" | "standalone";

export async function promptPwaInstall(): Promise<InstallResult> {
  if (isStandaloneDisplay()) return "standalone";
  const prompt = deferredPrompt;
  if (!prompt) return "unavailable";
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  if (outcome === "accepted") {
    deferredPrompt = null;
    notify();
  }
  return outcome;
}
