import { apiGet, type ApiEnvelope } from "@/lib/api-client";

/** Numeric values match the API enum; labels are intentionally user-facing. */
export const PROFILE_ISSUES = [
  { value: 0, key: "IncompleteName", label: "Incomplete name" },
  { value: 1, key: "MissingPhoneNumber", label: "Missing phone number" },
  { value: 2, key: "MissingEmailAddress", label: "Missing email address" },
  { value: 3, key: "InvalidPhoneNumber", label: "Invalid phone number" },
  { value: 4, key: "InvalidEmailAddress", label: "Invalid email address" },
  { value: 5, key: "MissingBothContactIdentifiers", label: "No login contact" },
  { value: 6, key: "MissingJoiningInformation", label: "Missing enrolment date" },
  { value: 7, key: "UnresolvedContactConflict", label: "Contact conflict" },
] as const;

export function profileIssueLabel(value: number | string) {
  return PROFILE_ISSUES.find((issue) => issue.value === Number(value) || issue.key === value)?.label ?? String(value);
}

export interface ProfileCorrectionPage {
  items: { userId: string; membershipNumber: string | null; name: string | null; issues: (number | string)[] }[];
  pageNumber: number; pageSize: number; totalCount: number; totalPages: number;
}

export function listProfileCorrections(pageNumber: number, pageSize: number, issues: number[]) {
  const query = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) });
  issues.forEach((issue) => query.append("issues", String(issue)));
  return apiGet<ApiEnvelope<ProfileCorrectionPage>>(`/api/v1/admin/member-profile-corrections?${query}`);
}
