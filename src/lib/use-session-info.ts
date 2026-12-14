"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseSessionInfoCookie, SESSION_INFO_COOKIE_NAME } from "@/lib/session";

function subscribe(callback: () => void) {
  window.addEventListener("focus", callback);
  return () => window.removeEventListener("focus", callback);
}

function snapshot() {
  return document.cookie.split("; ").find((row) => row.startsWith(`${SESSION_INFO_COOKIE_NAME}=`))?.slice(SESSION_INFO_COOKIE_NAME.length + 1) ?? "";
}

/** Read the browser session after hydration without a second effect-driven render. */
export function useSessionInfo() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return useMemo(() => ({ ready: raw !== null, session: parseSessionInfoCookie(raw) }), [raw]);
}
