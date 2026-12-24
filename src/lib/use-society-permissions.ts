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
  return { loading, error, permissionKeys: keys, hasPermission: (key: string) => permissionSet.has(key) };
}
