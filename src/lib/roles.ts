/**
 * Role and navigation model, per the locked PRD (Revision 3):
 *
 *   - Developer superadmin: full in-app control, no Member entity of
 *     its own, own audit trail visible only to itself.
 *   - Onward superadmin: the business owner — assigns Supervisors,
 *     views audit logs. Cannot create a society: per the PRD decision,
 *     society creation stays Developer-Superadmin-only even though
 *     society count is dynamic (DeveloperSuperadminSocietiesController's
 *     [Authorize] on the backend enforces this — an earlier version of
 *     this comment said Onward Superadmin could create societies; it
 *     couldn't, on the backend, and that was the bug, not this line).
 *   - Per society: one Supervisor, one President (mutually exclusive —
 *     a person holds one or the other, not both), at least four
 *     Admins, and many Members. Society data is isolated: only a
 *     superadmin can see across societies.
 *   - PIN-reset approval is a Supervisor/President/superadmin
 *     responsibility (any one of them, not a joint approval) — not
 *     Admin. A Member requests one from My Records while signed in;
 *     see src/lib/api/pin-reset.ts. Redemption now happens through the
 *     unified src/app/login/page.tsx (which calls
 *     src/lib/api/account-identify.ts first) rather than a dedicated
 *     /forgot-pin page — that route still exists but just redirects here.
 *   - Profile-change review is a Supervisor responsibility — a Member has
 *     no self-service profile edit, only a request a Supervisor approves
 *     or rejects. See src/lib/api/profile-update-requests.ts.
 *
 * Session identity comes from the real login/session.ts flow; there is no
 * privileged demo-session fallback in production.
 */
export type Role =
  | "developer_superadmin"
  | "onward_superadmin"
  | "supervisor"
  | "president"
  | "admin"
  | "member";

export const ROLE_LABELS: Record<Role, string> = {
  developer_superadmin: "Developer Superadmin",
  onward_superadmin: "Onward Superadmin",
  supervisor: "Supervisor",
  president: "President",
  admin: "Admin",
  member: "Member",
};

export function isSuperadmin(role: Role): boolean {
  return role === "developer_superadmin" || role === "onward_superadmin";
}

export interface NavItem {
  label: string;
  href: string;
  /** Optional icon key for menu items that share the same route. */
  iconHref?: string;
  /** "all" renders for every role; otherwise an explicit allow-list. */
  roles: Role[] | "all";
  permission?: string;
  children?: NavItem[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", roles: "all" },
  { label: "Societies Overview", href: "/societies", roles: ["developer_superadmin", "onward_superadmin"] },
  // Member-only pages. On phones these are the bottom tab bar
  // (components/member/MemberTabBar.tsx): Home is "Dashboard" above,
  // then Profile and Settings.
  { label: "Profile", href: "/records", roles: ["member", "admin", "supervisor", "president"] },
  { label: "Settings", href: "/settings", roles: ["member", "supervisor", "developer_superadmin", "onward_superadmin"] },
  {
    label: "Financial Records",
    href: "/financial-records",
    // POST-only create endpoint now exists (FinancialTransactionsControllers)
    // for exactly these two roles — Admin (own society, implicit) and
    // Developer Superadmin (any society, via the sidebar switcher).
    // Supervisor, President and Onward Superadmin have no create
    // endpoint and no list/read endpoint exists for anyone yet, so this
    // nav item — and (app)/financial-records/page.tsx — stays limited
    // to a create form for just these two roles.
    roles: ["admin", "developer_superadmin", "supervisor", "president"],
    children: [
      { label: "Record Entry", href: "/financial-records", roles: ["admin", "developer_superadmin", "supervisor", "president"], permission: "financial.transactions.create" },
      { label: "Transactions", href: "/financial-records/transactions", roles: ["admin", "developer_superadmin", "supervisor", "president"], permission: "financial.records.view" },
    ],
  },
  {
    label: "Monthly Schedule",
    href: "/monthly-import",
    // Workbook validation/import is available to Admin and superadmins.
    roles: ["admin", "developer_superadmin", "onward_superadmin", "supervisor", "president"],
    children: [
      { label: "Monthly Import", href: "/monthly-import", iconHref: "/monthly-transaction-import", roles: ["admin", "developer_superadmin", "onward_superadmin"], permission: "financial.import" },
      { label: "Schedule", href: "/monthly-import/schedule", roles: ["admin", "supervisor", "developer_superadmin", "onward_superadmin", "president"], permission: "society.settings.update" },
    ],
  },
  { label: "Loans", href: "/loans", roles: ["member", "admin", "supervisor", "president", "developer_superadmin", "onward_superadmin"], permission: "loans.view" },
  { label: "Reports", href: "/reports", roles: ["admin", "supervisor", "president", "developer_superadmin", "onward_superadmin"], permission: "reports.view" },
  {
    label: "PIN Reset Requests",
    href: "/pin-resets",
    // Matches PinResetRequestsController's [Authorize(Roles = ...)] exactly.
    roles: ["supervisor", "president", "developer_superadmin", "onward_superadmin"],
    permission: "pin-resets.view",
  },
  {
    label: "Profile Update Requests",
    href: "/profile-requests",
    // Profile correction reviews are restricted to Supervisors.
    roles: ["supervisor"],
    permission: "profile-requests.view",
  },
  {
    label: "Assign Roles",
    href: "/assign-roles",
    // The one place Supervisor, President and Admin get assigned —
    // Supervisor (own society, President + Admin only — the backend
    // has no route for a Supervisor to change their own role) and
    // Developer/Onward Superadmin (any society, all three). See
    // (app)/assign-roles/page.tsx, which also enforces that Supervisor,
    // President and Admin can never be held by the same person at once.
    roles: ["supervisor", "developer_superadmin", "onward_superadmin"],
    permission: "roles.assign",
  },
  {
    label: "Assign Permissions",
    href: "/assign-permissions",
    roles: ["supervisor", "developer_superadmin", "onward_superadmin"],
    permission: "roles.assign",
  },
  // No standalone "Societies" nav item — the sidebar's society switcher
  // (Sidebar.tsx, superadmin roles only) now owns switching societies,
  // with "Manage" (→ /societies/[id], the Supervisor/President
  // assignment forms) and "New society" (Developer Superadmin only)
  // links right beside it. /societies/new and /societies/[id] still
  // exist — just reached from the switcher instead of a nav item; the
  // old list-all-societies table (/societies) isn't linked from
  // anywhere in the UI anymore.
  {
    label: "Members",
    href: "/members",
    // DeveloperSuperadminMemberImportsController's [Authorize(Roles =
    // "Developer Superadmin")] is exact — not Onward Superadmin too,
    // unlike most other developer_superadmin/onward_superadmin pairs in
    // this list. A one-time onboarding step per new society (assign the
    // society code, then optionally load the existing member roster and
    // opening balances); after that, members and records are entered by
    // hand. See (app)/import/page.tsx.
    roles: ["developer_superadmin", "onward_superadmin", "supervisor", "president", "admin"],
    permission: "members.view",
    children: [
      { label: "All Members", href: "/members", roles: ["developer_superadmin", "onward_superadmin", "supervisor", "president", "admin"], permission: "members.view" },
      { label: "Member Import", href: "/import", roles: ["developer_superadmin"], permission: "financial.import" },
        { label: "Profile Corrections", href: "/profile-corrections", roles: ["admin"], permission: "profile-requests.view" },
    ],
  },
  {
    label: "Audit Log",
    href: "/audit-log",
    // Developer Superadmin sees its own private trail
    // (DeveloperSuperadminAuditLogsController); Onward Superadmin sees a
    // separate, filterable, umbrella-wide log
    // (OnwardSuperadminAuditLogsController) that deliberately excludes
    // the Developer Superadmin's private events — see (app)/audit-log/
    // page.tsx, which picks the endpoint per session.role.
    roles: ["developer_superadmin", "onward_superadmin"],
    permission: "audit.view-all",
  },
];

export function navItemsForRole(role: Role, permissionKeys?: ReadonlySet<string>): NavItem[] {
  // Member self-service is scoped by dedicated backend endpoints rather than
  // society officer assignments. Officer and superadmin navigation follows
  // the society permission set returned by the API.
  const canSee = (item: NavItem) => role === "member" || !item.permission || !permissionKeys ||
    permissionKeys.has(item.permission) ||
    (item.permission === "financial.transactions.create" && permissionKeys.has("financial.create")) ||
    (item.permission === "financial.records.view" && permissionKeys.has("financial.view")) ||
    (item.permission === "society.settings.update" && permissionKeys.has("society.settings")) ||
    (item.permission === "pin-resets.view" && permissionKeys.has("pin-resets.manage")) ||
    (item.permission === "profile-requests.view" && permissionKeys.has("profile-requests.manage"));
  return NAV_ITEMS.filter((item) => (item.roles === "all" || item.roles.includes(role)) && canSee(item))
    .map((item) => ({
      ...item,
      children: item.children?.filter((child) => (child.roles === "all" || child.roles.includes(role)) && canSee(child)),
    }))
    .filter((item) => !item.children || item.children.length > 0);
}
