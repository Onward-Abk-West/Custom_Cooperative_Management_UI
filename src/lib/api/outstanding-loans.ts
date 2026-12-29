import { apiGet, type ApiEnvelope } from "@/lib/api-client";
import type { Role } from "@/lib/roles";

export interface OutstandingLoanItem {
  memberId: string;
  memberName: string;
  membershipNumber: string | null;
  category: string;
  outstandingBalance: number;
  importedBalance: number;
  managedBalance: number;
  managedLoanCount: number;
  originalImportedBalance: number;
  importedTotalRepaid: number;
}

export interface OutstandingLoanPage {
  items: OutstandingLoanItem[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  totalOutstandingBalance: number;
  availableCategories: string[];
}

export interface OutstandingLoanQuery {
  pageNumber?: number;
  pageSize?: number;
  memberId?: string;
  category?: string;
  search?: string;
  minimumBalance?: number;
  maximumBalance?: number;
}

function outstandingPath(role: Role, societyId: string) {
  if (role === "member") return "/api/v1/members/me/outstanding-loans";
  if (role === "developer_superadmin") {
    return `/api/v1/developer-superadmin/societies/${encodeURIComponent(societyId)}/loans/outstanding`;
  }
  if (role === "onward_superadmin") {
    return `/api/v1/onward-superadmin/societies/${encodeURIComponent(societyId)}/loans/outstanding`;
  }
  return "/api/v1/loans/outstanding";
}

export function listOutstandingLoans(role: Role, societyId: string, query: OutstandingLoanQuery = {}) {
  const params = new URLSearchParams({
    pageNumber: String(query.pageNumber ?? 1),
    pageSize: String(query.pageSize ?? 100),
  });
  if (query.category) params.set("category", query.category);
  if (query.search && role !== "member") params.set("search", query.search);
  if (query.minimumBalance !== undefined) params.set("minimumBalance", String(query.minimumBalance));
  if (query.maximumBalance !== undefined) params.set("maximumBalance", String(query.maximumBalance));
  return apiGet<ApiEnvelope<OutstandingLoanPage>>(`${outstandingPath(role, societyId)}?${params.toString()}`);
}
