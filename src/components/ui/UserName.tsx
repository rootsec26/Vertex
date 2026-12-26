"use client";

import { ROLE_META } from "@/lib/constants";
import { useApp } from "@/lib/store";
import type { User } from "@/lib/types";
import { VerifiedMark } from "./Badges";

/** Clickable member name that opens the identity-safe profile card. */
export function UserName({
  user,
  className = "",
  showVerified = true,
}: {
  user: User;
  className?: string;
  showVerified?: boolean;
}) {
  const { openProfile } = useApp();
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openProfile(user.id);
        }}
        className={`truncate font-semibold hover:underline ${className}`}
      >
        {user.name}
      </button>
      {showVerified && ROLE_META[user.role].verified && <VerifiedMark />}
    </span>
  );
}
