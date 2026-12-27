"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { FocusSheet } from "@/components/focus/FocusSheet";
import { InboxPanel } from "@/components/inbox/InboxPanel";
import { InviteSheet } from "@/components/inbox/InviteSheet";
import { MyProfileSheet } from "@/components/profile/MyProfileSheet";
import { ReportSheet } from "@/components/settings/ReportSheet";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { SettingsSheet } from "@/components/settings/SettingsSheet";
import { LogoMark } from "@/components/ui/Logo";
import { useApp } from "@/lib/store";
import { BottomNav } from "./BottomNav";
import { ConnectionBanner } from "./ConnectionBanner";
import { PushOptInBanner } from "./PushOptInBanner";
import { Rail } from "./Rail";
import { Sidebar } from "./Sidebar";
import { Toast } from "./Toast";
import { TopBar } from "./TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, authed, sheet, profileId, closeSheet } = useApp();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    // TODO(supabase): replace with session check (supabase.auth.getSession / middleware)
    if (ready && !authed) router.replace("/login");
  }, [ready, authed, router]);

  if (!ready || !authed) {
    return (
      <div className="flex h-dvh items-center justify-center bg-bg">
        <div className="animate-pulse">
          <LogoMark size={48} />
        </div>
      </div>
    );
  }

  const isHome = pathname === "/";
  const showBottomNav = isHome || /^\/forum\/[^/]+$/.test(pathname);

  return (
    <div className="flex h-dvh flex-col bg-bg md:flex-row">
      <Rail />
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {isHome && <TopBar />}
        <div className="flex min-h-0 flex-1">
          <aside
            className={`min-h-0 w-full flex-col border-line bg-side/80 backdrop-blur-xl md:w-[340px] md:shrink-0 md:border-e lg:w-[380px] xl:w-[400px] ${
              isHome ? "flex" : "hidden md:flex"
            }`}
          >
            <InboxPanel />
          </aside>
          <main
            className={`min-h-0 min-w-0 flex-1 flex-col bg-bg ${
              isHome ? "hidden md:flex" : "flex"
            }`}
          >
            {children}
          </main>
        </div>
      </div>
      {showBottomNav && <BottomNav />}
      <ConnectionBanner />
      <PushOptInBanner />

      {sheet === "settings" && <SettingsSheet />}
      {sheet === "myProfile" && <MyProfileSheet />}
      {sheet === "invite" && <InviteSheet />}
      {sheet === "report" && <ReportSheet />}
      {sheet === "focus" && <FocusSheet onClose={closeSheet} />}
      {profileId && <ProfileCard />}
      <Toast />
    </div>
  );
}
