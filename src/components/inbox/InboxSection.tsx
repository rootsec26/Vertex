"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { UnreadBadge } from "@/components/ui/Badges";

export function InboxSection({
  title,
  unread = 0,
  action,
  children,
  defaultOpen = true,
  forceOpen = false,
}: {
  title: string;
  unread?: number;
  action?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  forceOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = open || forceOpen;

  return (
    <section className="px-2 pt-1">
      <div className="flex items-center gap-1 px-1">
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={isOpen}
          className="flex flex-1 items-center gap-2 rounded-lg px-2 py-2 text-start text-[11px] font-semibold tracking-wide text-muted/90 transition hover:text-fg"
        >
          <ChevronDown
            size={15}
            className={`transition-transform ${isOpen ? "" : "rotate-90"}`}
          />
          <span>{title}</span>
          {!isOpen && <UnreadBadge count={unread} />}
        </button>
        {action}
      </div>
      {isOpen && <div className="flex flex-col gap-0.5 pb-1">{children}</div>}
    </section>
  );
}
