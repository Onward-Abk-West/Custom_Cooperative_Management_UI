"use client";

import { formatMembershipNumber } from "@/lib/membership-number";
import { useSessionInfo } from "@/lib/use-session-info";

export function MembershipNumber({ value, fallback = "—", template = false }: {
  value?: string | null; fallback?: string; template?: boolean;
}) {
  const { session } = useSessionInfo();
  return <>{formatMembershipNumber(value, session?.role, template) ?? fallback}</>;
}
