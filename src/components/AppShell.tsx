"use client";

import { useEffect, useState } from "react";
import { Sidebar, MenuIcon } from "@/components/Sidebar";
import type { Role } from "@/lib/roles";
import type { Society } from "@/lib/mock-session";
import { SocietyProvider } from "@/lib/society-context";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { MemberTabBar } from "@/components/member/MemberTabBar";
import { MoneyPopupProvider } from "@/components/money/MoneyPopup";
import { getMyProfile } from "@/lib/api/members";
import { PROFILE_PICTURE_EVENT } from "@/lib/api/profile-picture";
import { NavigationTip } from "@/components/NavigationTip";

/**
 * Composes the sidebar with the rest of the authenticated shell.
 * `mobileOpen` has to live here rather than inside Sidebar itself:
 * the drawer's own close button is inside Sidebar, but the button
 * that *opens* it is the hamburger in this file's mobile header bar
 * — two components need the same boolean, so it's lifted to their
 * nearest shared parent instead of duplicated or reached for a
 * global store the way the collapse flag is (collapse only has one
 * reader/writer: Sidebar itself).
 *
 * (app)/layout.tsx stays a server component (it reads the session);
 * this client component is what actually needs the interactive
 * state, so the server layout just passes session data through as
 * props and renders this around `children`.
 */
export function AppShell({
  role,
  societies,
  currentSocietyId,
  userName,
  children,
}: {
  role: Role;
  societies: Society[];
  currentSocietyId: string;
  userName: string;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Society users get the quick Home/Profile/Settings tabs on phones.
  // Staff retain the hamburger menu as well for their additional sections.
  const isMember = role === "member";
  const showMobileTabs = (["member", "admin", "supervisor", "president"] as Role[]).includes(role);

  // Society users can read their own profile, so their picture can show in
  // the PWA/mobile shell as well as desktop. System-level superadmins keep
  // the initials treatment because they do not belong to a society.
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!( ["member", "admin", "supervisor", "president"] as Role[]).includes(role)) return;
    let cancelled = false;
    getMyProfile()
      .then((response) => {
        if (!cancelled && response.success && response.data) {
          setPictureUrl(response.data.profilePictureUrl);
        }
      })
      .catch(() => {
        // Initials stay.
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  // Settings changes the picture without a reload; keep the sidebar in step.
  useEffect(() => {
    function onPictureChanged(event: Event) {
      const url = (event as CustomEvent<{ url: string | null }>).detail?.url ?? null;
      setPictureUrl(url);
    }
    window.addEventListener(PROFILE_PICTURE_EVENT, onPictureChanged);
    return () => window.removeEventListener(PROFILE_PICTURE_EVENT, onPictureChanged);
  }, []);

  return (
    <SocietyProvider initialSocietyId={currentSocietyId}>
      <MoneyPopupProvider>
      <div className="app-safe-area flex min-h-dvh min-w-0 overflow-x-hidden bg-brand-cream">
        <Sidebar
          role={role}
          societies={societies}
          userName={userName}
          userPictureUrl={pictureUrl}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {!isMember && (
            <header className="fixed inset-x-0 top-0 z-[70] flex h-16 items-center gap-3 border-b border-brand-line bg-surface-header px-4 shadow-sm backdrop-blur md:hidden">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                title="Open navigation menu"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-line bg-surface-card text-brand-ink shadow-sm transition hover:border-brand-green hover:text-brand-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              >
                <MenuIcon className="h-6 w-6" />
              </button>
              <span className="min-w-0 flex-1 font-heading text-xs font-bold leading-tight text-brand-green">
                Onward Abeokuta West Union
              </span>
              <InstallPrompt className="ml-auto shrink-0" popoverAlign="right" />
            </header>
          )}

          <main
            className={`mx-auto min-w-0 w-full max-w-6xl flex-1 px-4 ${
              showMobileTabs
                ? isMember
                  ? "pb-32 pt-0 md:pb-6 md:pt-6"
                  : "pb-32 pt-20 md:pb-6 md:pt-6"
                : "py-20 md:py-6"
            }`}
          >
            <NavigationTip isMember={showMobileTabs} />
            {children}
          </main>
        </div>

        {showMobileTabs && <MemberTabBar />}
      </div>
      </MoneyPopupProvider>
    </SocietyProvider>
  );
}
