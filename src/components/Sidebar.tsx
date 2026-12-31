"use client";

import { useSocietyDirectory } from "@/lib/use-society-directory";
import { Avatar } from "@/components/member/Avatar";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isSuperadmin, navItemsForRole, ROLE_LABELS, type Role } from "@/lib/roles";
import { useSocietyPermissions } from "@/lib/use-society-permissions";
import type { Society } from "@/lib/mock-session";
import { listSocieties } from "@/lib/api/societies";
import { listAccessibleSocieties, switchActiveSociety } from "@/lib/api/auth";
import { logout } from "@/lib/session";
import { useSociety } from "@/lib/society-context";
import { CooperativeMark } from "@/components/illustrations/CooperativeMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { navIconFor } from "@/components/NavIcons";
import { usePendingPinResetCount } from "@/lib/use-pending-pin-resets";
import { useMonthlyImportSchedule } from "@/lib/use-monthly-import-schedule";

const PIN_RESETS_HREF = "/pin-resets";

const COLLAPSE_KEY = "onward-sidebar-collapsed";
const COLLAPSE_EVENT = "onward-sidebar-collapsed-change";

/**
 * Collapsed/expanded is read the same way ThemeToggle reads the
 * theme — via useSyncExternalStore off localStorage — rather than
 * useState+useEffect, since the source of truth (what the visitor
 * chose last time) lives outside React. `storage` only fires in
 * *other* tabs, so setSidebarCollapsed also dispatches a same-tab
 * custom event any open Sidebar instance can subscribe to.
 */
function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getServerSnapshotCollapsed(): boolean {
  return false;
}

function setSidebarCollapsed(next: boolean) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
  } catch {
    // Private browsing / blocked storage — collapse still works for
    // this page load, it just won't be remembered next visit.
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function MenuIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={props.className} aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function CloseIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={props.className} aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function LogoutIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={props.className} aria-hidden="true">
      <path d="M15 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </svg>
  );
}

function PlusIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={props.className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SettingsIcon(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={props.className} aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
  );
}

function ChevronIcon({ collapsed, className }: { collapsed: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform ${collapsed ? "rotate-180" : ""} ${className ?? ""}`}
      aria-hidden="true"
    >
      <path d="M14 5l-7 7 7 7" />
    </svg>
  );
}

/**
 * Collapsible app-shell sidebar — the primary nav, replacing the old
 * horizontal AppNav pills (src/components/AppNav.tsx, now unused —
 * same situation as src/app/(app)/page.tsx: flagged for deletion,
 * can't remove it myself). Two independent states: `collapsed`
 * (persisted icon-only rail, available from tablet up — md: and
 * above) and `mobileOpen` (an ephemeral off-canvas drawer below the
 * md breakpoint — phone widths only now — controlled by AppShell so
 * the mobile header's hamburger button can open it too).
 */
export function Sidebar({
  role,
  societies,
  userName,
  userPictureUrl,
  mobileOpen,
  onCloseMobile,
}: {
  role: Role;
  societies: Society[];
  userName: string;
  /** Profile picture, for roles that can read their own (members). */
  userPictureUrl?: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    getServerSnapshotCollapsed
  );
  const pathname = usePathname();
  const items = useMemo(() => navItemsForRole(role), [role]);
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  // The switcher below writes here, and any page (Members, in
  // particular) reads the same value back via useSociety() — see
  // src/lib/society-context.tsx. This replaces what used to be local
  // state that nothing outside Sidebar could see.
  const { societyId, setSocietyId } = useSociety();
  const permissions = useSocietyPermissions(societyId, Boolean(societyId));
  const permissionSet = useMemo(() => new Set(permissions.permissionKeys), [permissions.permissionKeys]);
  const itemsWithPermissions = useMemo(() => navItemsForRole(role, permissionSet), [role, permissionSet]);
  const directory = useSocietyDirectory(societyId, itemsWithPermissions.some((item) => item.href === "/members"), role === "developer_superadmin");
  const navigationItems = itemsWithPermissions.map((item) => ({ ...item, children: item.children?.filter((child) => child.href !== "/import" || directory.importEnabled) }));
  const [loggingOut, setLoggingOut] = useState(false);
  // Pending-request badge on the "PIN Reset Requests" item — only for
  // roles whose nav includes that item (the same four roles the endpoint
  // allows, so no call is made, and no 403 raised, for anyone else).
  const showsPinResets = items.some((item) =>
    item.href === PIN_RESETS_HREF || item.children?.some((child) => child.href === PIN_RESETS_HREF));
  const { count: pinResetCount } = usePendingPinResetCount(role, societyId, showsPinResets);
  const showsFinancialRecords = itemsWithPermissions.some((item) => item.href === "/financial-records");
  const { duePeriods: monthlyImportDuePeriods } = useMonthlyImportSchedule(societyId, showsFinancialRecords);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    // logout() (src/lib/session.ts) ends with a hard navigation to
    // /login on success, so there's normally nothing to reset this
    // state back for — it's here only to guard against a second click
    // while the (best-effort) revoke call is in flight.
    await logout();
  }

  // The (app)/layout.tsx server component can't fetch this itself (no
  // access to the in-memory access token — see its own comment), so for
  // a real session it always passes societies={[]}. Superadmin roles
  // fetch the real list here, client-side, on mount; every other role
  // only ever belongs to their own society (session.societyId, already
  // passed in as currentSocietyId) so no switcher is needed and this
  // fetch is skipped entirely.
  const [liveSocieties, setLiveSocieties] = useState<Society[]>(societies);
  const [switchingSociety, setSwitchingSociety] = useState(false);

  useEffect(() => {
    if (!isSuperadmin(role) && role !== "supervisor") return;
    let cancelled = false;
    const request = isSuperadmin(role)
      ? listSocieties(1, 100).then((response) => response.data?.items ?? [])
      : listAccessibleSocieties().then((response) => response.data ?? []);
    request
      .then((items) => {
        if (cancelled) return;
        setLiveSocieties(items);
        setSocietyId((current) => current || items[0]?.id || "");
      })
      .catch(() => {
        // Leave liveSocieties as whatever was passed in — the switcher
        // stays hidden per the societies.length > 0 guard below.
      });
    return () => {
      cancelled = true;
    };
    // role is fixed for the life of a signed-in session — re-running
    // this on every societyId change would re-fetch on each selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  async function handleSocietyChange(nextSocietyId: string) {
    if (!nextSocietyId || nextSocietyId === societyId || switchingSociety) return;
    if (role === "supervisor") {
      setSwitchingSociety(true);
      try {
        await switchActiveSociety(nextSocietyId);
        setSocietyId(nextSocietyId);
        window.location.reload();
      } catch {
        setSwitchingSociety(false);
      }
      return;
    }
    setSocietyId(nextSocietyId);
  }

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseMobile();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    const activeParents = items.filter((item) => item.children?.some((child) =>
      pathname === child.href || pathname.startsWith(`${child.href}/`))).map((item) => item.href);
    // Synchronize expanded navigation with the current route.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setExpandedMenus((current) => [...new Set([...current, ...activeParents])]);
  }, [pathname, items]);

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(16rem,85vw)] shrink-0 flex-col border-r border-brand-line bg-brand-cream md:bg-surface-card transition-transform duration-200 md:sticky md:top-0 md:z-auto md:h-screen md:w-64 md:translate-x-0 md:transition-[width] ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "md:w-[76px]" : "md:w-64"}`}
      >
        <div className="flex items-center gap-2 border-b border-brand-line px-4 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-green to-brand-green-deep">
            <CooperativeMark className="h-6 w-6" />
          </div>
          {!collapsed && (
            <span className="min-w-0 flex-1 font-heading text-[11px] font-bold leading-tight text-brand-green">
              Onward Abeokuta West Union
            </span>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="ml-auto shrink-0 rounded-full p-1.5 text-brand-ink/60 transition hover:bg-brand-line/30 md:hidden"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {(isSuperadmin(role) || role === "supervisor") && liveSocieties.length > 1 && !collapsed && (
          <div className="border-b border-brand-line px-3 py-3">
            <label htmlFor="sidebar-society" className="sr-only">
              Society
            </label>
            <select
              id="sidebar-society"
              value={societyId}
              onChange={(e) => void handleSocietyChange(e.target.value)}
              disabled={switchingSociety}
              className="w-full rounded-lg border border-brand-line bg-brand-line/25 px-2.5 py-2 text-xs font-medium text-brand-ink outline-none focus:border-brand-gold"
            >
              {liveSocieties.map((society) => (
                <option key={society.id} value={society.id}>
                  {society.name}
                </option>
              ))}
            </select>

            <div className="mt-2 flex items-center gap-3">
              {societyId && (
                <Link
                  href={`/societies/${societyId}`}
                  onClick={onCloseMobile}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-ink/60 transition hover:text-brand-ink"
                >
                  <SettingsIcon className="h-3.5 w-3.5" />
                  Manage
                </Link>
              )}
              {/* Only Developer Superadmin can create a society — decided,
                  not Onward Superadmin, per the PRD (society count is
                  dynamic but society creation stays Developer-only). See
                  DeveloperSuperadminSocietiesController's [Authorize] on
                  the backend, which this mirrors exactly. */}
              {role === "developer_superadmin" && (
                <Link
                  href="/societies/new"
                  onClick={onCloseMobile}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-gold-dark transition hover:underline"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  New society
                </Link>
              )}
            </div>
          </div>
        )}

        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2 py-3">
          <ul className="flex flex-col gap-1">
            {navigationItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`) ||
                Boolean(item.children?.some((child) => pathname === child.href || pathname.startsWith(`${child.href}/`)));
              const hasChildren = Boolean(item.children?.length);
              const expanded = expandedMenus.includes(item.href);
              const ItemIcon = navIconFor(item.href);
              const badge =
                item.href === "/members" && directory.count !== null ? directory.count.toLocaleString() : item.href === PIN_RESETS_HREF && pinResetCount && pinResetCount > 0
                  ? pinResetCount > 99
                    ? "99+"
                    : String(pinResetCount)
                  : item.href === "/financial-records" && monthlyImportDuePeriods.length > 0
                    ? "Due"
                    : null;
              const badgeLabel = item.href === "/members" ? `${badge} total members` : item.href === "/financial-records"
                ? "monthly import due"
                : `${badge} pending`;
              return (
                <li key={item.href}>
                  {hasChildren ? <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => {
                      if (collapsed) setSidebarCollapsed(false);
                      setExpandedMenus((current) => expanded
                        ? current.filter((href) => href !== item.href)
                        : [...current, item.href]);
                    }}
                    title={
                      badge ? `${item.label} (${badgeLabel})` : item.label
                    }
                    className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-brand-green text-brand-cream"
                        : "text-brand-ink/70 hover:bg-brand-line/30 hover:text-brand-ink"
                    } ${collapsed ? "justify-center" : ""}`}
                  >
                    <ItemIcon className="h-5 w-5 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && hasChildren && <span aria-hidden className={`ml-auto text-xs transition-transform ${expanded ? "rotate-180" : ""}`}>⌄</span>}
                    {badge && (
                      <span
                        aria-label={badgeLabel}
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-5 ${item.href === "/members" ? "bg-brand-gold text-black" : "bg-status-bad text-white"} ${
                          collapsed ? "absolute right-1 top-1 !min-w-4 !px-1 !text-[10px] !leading-4" : "ml-auto"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button> : <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={badge ? `${item.label} (${badgeLabel})` : item.label}
                    onClick={onCloseMobile}
                    className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? "bg-brand-green text-brand-cream" : "text-brand-ink/70 hover:bg-brand-line/30 hover:text-brand-ink"} ${collapsed ? "justify-center" : ""}`}
                  ><ItemIcon className="h-5 w-5 shrink-0" />{!collapsed && <span className="truncate">{item.label}</span>}</Link>}
                  {hasChildren && expanded && !collapsed && <ul className="ml-5 mt-1 flex flex-col gap-1 border-l border-brand-line pl-3">
                    {item.children!.map((child) => {
                      const childActive = pathname === child.href || pathname.startsWith(`${child.href}/`);
                      const ChildIcon = navIconFor(child.iconHref ?? child.href);
                      return <li key={child.href}><Link href={child.href} onClick={onCloseMobile} aria-current={childActive ? "page" : undefined} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition ${childActive ? "bg-brand-green/15 text-brand-green-deep" : "text-brand-ink/65 hover:bg-brand-line/30 hover:text-brand-ink"}`}><ChildIcon className="h-4 w-4 shrink-0"/><span className="truncate">{child.label}</span>{child.href === "/members" && directory.count !== null && <span aria-label={`${directory.count.toLocaleString()} total members`} className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-brand-gold/20 px-1.5 text-[11px] font-bold leading-5 text-heading">{directory.count.toLocaleString()}</span>}{child.href === PIN_RESETS_HREF && pinResetCount !== null && pinResetCount > 0 && <span aria-label={`${pinResetCount} pending PIN requests`} className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-brand-gold/20 px-1.5 text-[11px] font-bold leading-5 text-heading">{pinResetCount}</span>}</Link></li>;
                    })}
                  </ul>}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-brand-line p-3">
          <div className={`flex items-center gap-2 ${collapsed ? "justify-center" : ""}`}>
            {userPictureUrl ? (
              <Avatar pictureUrl={userPictureUrl} name={userName} size="sm" className="h-8 w-8" />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-line/40 text-xs font-bold text-brand-ink">
                {initials(userName)}
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-xs font-semibold text-brand-ink">
                  {userName}
                </p>
                <p className="truncate text-[11px] text-brand-ink/50">
                  {ROLE_LABELS[role]}
                </p>
              </div>
            )}
            <ThemeToggle className="!h-8 !w-8 shrink-0" />
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title={collapsed ? "Log out" : undefined}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-brand-line py-1.5 text-xs font-medium text-brand-ink/60 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
          >
            <LogoutIcon className="h-4 w-4" />
            {!collapsed && (loggingOut ? "Logging out…" : "Log out")}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed(!collapsed)}
            aria-pressed={collapsed}
            className="mt-2 hidden w-full items-center justify-center gap-2 rounded-lg border border-brand-line py-1.5 text-xs font-medium text-brand-ink/60 transition hover:bg-brand-line/30 hover:text-brand-ink md:flex"
          >
            <ChevronIcon collapsed={collapsed} className="h-4 w-4" />
            {!collapsed && "Collapse"}
          </button>
        </div>
      </aside>
    </>
  );
}

export { MenuIcon };
