"use client";

import { useEffect, useState } from "react";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { MemberHome } from "@/components/member/MemberHome";
import { getMyProfile } from "@/lib/api/members";
import { effectiveRole, mapBackendRoles, readSessionInfo } from "@/lib/session";
import type { Role } from "@/lib/roles";

/**
 * Resolves the live role before choosing the dashboard. The readable session
 * cookie is intentionally only a fast hint; an installed PWA can retain it
 * after a society role changes. The profile endpoint is authoritative for
 * the current user's role list.
 */
export function DashboardRouter({ fallbackName }: { fallbackName?: string }) {
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    let cancelled = false;
    const session = readSessionInfo();
    if (!session) {
      setRole("member");
      return () => { cancelled = true; };
    }

    if (session.role === "developer_superadmin" || session.role === "onward_superadmin") {
      setRole(effectiveRole(session));
      return () => { cancelled = true; };
    }

    getMyProfile().then((response) => {
      if (cancelled) return;
      const liveRoles = response.success && response.data?.roles?.length
        ? mapBackendRoles(response.data.roles)
        : session.roles;
      setRole(effectiveRole({ role: session.role, roles: liveRoles }));
    }).catch(() => {
      if (!cancelled) setRole(effectiveRole(session));
    });

    return () => { cancelled = true; };
  }, []);

  if (!role) return <p className="text-sm text-brand-ink/60">Loading dashboard…</p>;
  if (role === "member") return <MemberHome fallbackName={fallbackName} />;
  return <DashboardClient roleOverride={role} />;
}
