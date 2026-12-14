import type { Role } from "@/lib/roles";

/** Keep canonical identifiers for API calls; format only their visible label. */
export function formatMembershipNumber(value: string | null | undefined, role?: Role | null, template = false) {
  if (!value) return null;
  if (role === "developer_superadmin" && !template) return value;
  const match = /^[A-Z0-9]{2,10}-(\d{6})$/i.exec(value.trim());
  return match ? String(Number(match[1])) : value;
}
