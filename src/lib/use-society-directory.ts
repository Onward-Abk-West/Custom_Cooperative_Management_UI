"use client";

import { useEffect, useState } from "react";
import { listSocietyMembers } from "@/lib/api/society-members";
import { getSociety } from "@/lib/api/societies";

const DIRECTORY_CHANGED = "onward-society-directory-changed";
export function notifySocietyDirectoryChanged(societyId: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DIRECTORY_CHANGED, { detail: { societyId } }));
}

export function useSocietyDirectory(societyId: string, enabled: boolean, includeImportState = false) {
  const [value, setValue] = useState<{ societyId: string; count: number | null; importEnabled: boolean }>({ societyId: "", count: null, importEnabled: false });
  useEffect(() => {
    if (!enabled || !societyId) return;
    let cancelled = false; let generation = 0;
    function load() {
      const current = ++generation;
      Promise.all([listSocietyMembers(societyId, 1, 1), includeImportState ? getSociety(societyId) : Promise.resolve(null)])
        .then(([members, society]) => {
          if (cancelled || current !== generation) return;
          if (!members.success || !members.data || (society && (!society.success || !society.data))) throw new Error("Directory unavailable");
          setValue({ societyId, count: members.data.totalCount, importEnabled: includeImportState ? society?.data?.memberImportEnabled !== false : false });
        }).catch(() => { if (!cancelled && current === generation) setValue({ societyId, count: null, importEnabled: false }); });
    }
    function changed(event: Event) { if ((event as CustomEvent<{ societyId: string }>).detail?.societyId === societyId) load(); }
    load();
    const interval = window.setInterval(load, 60_000);
    window.addEventListener("focus", load); window.addEventListener(DIRECTORY_CHANGED, changed);
    return () => { cancelled = true; window.clearInterval(interval); window.removeEventListener("focus", load); window.removeEventListener(DIRECTORY_CHANGED, changed); };
  }, [societyId, enabled, includeImportState]);
  return enabled && value.societyId === societyId ? value : { count: null, importEnabled: false };
}
