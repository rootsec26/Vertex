"use client";

import { useApp } from "@/lib/store";

export function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-8">
      <div className="animate-sheet-up glass rounded-full border border-line px-4 py-2.5 text-sm font-medium shadow-xl">
        {toast}
      </div>
    </div>
  );
}
