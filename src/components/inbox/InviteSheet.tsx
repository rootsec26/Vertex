"use client";

import { Check, X } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Avatar } from "@/components/ui/Avatar";
import { RoleBadge } from "@/components/ui/Badges";
import { useApp } from "@/lib/store";

export function InviteSheet() {
  const { closeSheet, dmRequests, getUser, acceptRequest, declineRequest, openProfile } =
    useApp();

  return (
    <Sheet title="طلبات المراسلة" onClose={closeSheet}>
      <p className="mb-4 text-[13px] leading-6 text-muted">
        أي طالب يقدر يبعتلك طلب مراسلة من صفحة ملفه. لما تقبله بتتفتح المحادثة
        الخاصة بينكم على طول.
      </p>

      {dmRequests.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-8 text-center text-sm text-muted">
          لا توجد طلبات جديدة
        </p>
      ) : (
        <ul className="space-y-2">
          {dmRequests.map((r) => {
            const u = getUser(r.userId);
            if (!u) return null;
            return (
              <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                <button onClick={() => openProfile(u.id)}>
                  <Avatar avatar={u.avatar} name={u.name} size={42} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{u.name}</span>
                    <RoleBadge role={u.role} />
                  </div>
                  <p className="truncate text-xs text-muted">{r.note}</p>
                </div>
                <button
                  onClick={() => acceptRequest(r.id)}
                  aria-label="قبول"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-ok/15 text-ok transition hover:bg-ok/25"
                >
                  <Check size={18} />
                </button>
                <button
                  onClick={() => declineRequest(r.id)}
                  aria-label="رفض"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-elev text-muted transition hover:text-rose-400"
                >
                  <X size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
