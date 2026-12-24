"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { getCurrentUserPermissions } from "@/lib/api/permissions";

export function useSocietyPermissions(societyId: string, enabled = true) {
  const [keys, setKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(enabled && Boolean(societyId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !societyId) {
      setKeys([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getCurrentUserPermissions(societyId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) {
          setKeys([]);
          setError(response.message || "Permissions could not be loaded.");
        } else {
          setKeys(response.data.permissionKeys);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setKeys([]);
        setError(err instanceof ApiError ? err.message : "Permissions could not be loaded.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [enabled, societyId]);

  const permissionSet = useMemo(() => new Set(keys), [keys]);
  const legacyAliases: Record<string, string[]> = {
    "members.manage": ["members.create", "members.update", "members.status.update", "members.credentials.reissue"],
    "financial.view": ["financial.records.view", "financial.summary.view"],
    "financial.create": ["financial.transactions.create", "financial.transactions.update"],
    "financial.configure": ["financial.categories.configure"],
    "loans.manage": ["loans.create", "loans.disburse", "loans.repay", "loans.documents.view"],
    "pin-resets.manage": ["pin-resets.view", "pin-resets.approve", "pin-resets.reject"],
    "profile-requests.manage": ["profile-requests.view", "profile-requests.approve", "profile-requests.reject"],
    "society.settings": ["society.settings.view", "society.settings.update"],
  };
  const hasPermission = (key: string) => permissionSet.has(key) ||
    (legacyAliases[key] ?? []).some(alias => permissionSet.has(alias));
  return { loading, error, permissionKeys: keys, hasPermission };
}
