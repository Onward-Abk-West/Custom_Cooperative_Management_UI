import { apiGet, type ApiEnvelope } from "@/lib/api-client";

export interface AuditTrailEntry {
  id: string;
  actorUserId: string;
  actorName: string | null;
  actorRole: string;
  societyId: string | null;
  societyName: string | null;
  action: string;
  affectedEntityType: string;
  affectedEntityId: string;
  affectedEntityName: string | null;
  previousValues: Record<string, string | null> | null;
  newValues: Record<string, string | null> | null;
  occurredAtUtc: string;
  owningService: string | null;
  memberId: string | null;
  memberName: string | null;
}

export interface AuditTrailServiceOption {
  key: string;
  name: string;
}

// Temporary compatibility catalog for an API deployment that has not yet
// exposed /audit-trail/services and /audit-trail/actions. The API remains the
// source of truth whenever those endpoints are available.
export const AUDIT_TRAIL_CATALOG_FALLBACK: Record<string, string[]> = {
  Authentication: ["Authentication.DeveloperSuperadminProvisioned", "Authentication.PinResetRequested", "Authentication.PinResetAuthorized", "Authentication.PinResetCompleted", "Authentication.PinResetRejected"],
  FinancialImports: ["MonthlyFinancialImport.Previewed", "MonthlyTransactionUpload.Completed", "FinancialImportPeriod.Completed", "FinancialImportPeriod.Reopened", "MonthlyFinancialImportSchedule.Configured", "MonthlyFinancialImportSchedule.Updated"],
  FinancialRecords: ["FinancialRecords.MemberExported", "FinancialRecords.SocietyExported"],
  FinancialTransactions: ["FinancialTransaction.Created", "FinancialTransaction.Updated"],
  Loans: ["LoanForm.Uploaded", "Loan.Created", "Loan.Disbursed", "Loan.RepaymentRecorded", "ImportedLoan.RepaymentRecorded"],
  MemberImports: ["DgtImport.Completed", "MemberImport.Enabled", "MemberImport.Previewed", "MemberImport.Revalidated", "MemberImport.Completed", "MemberImport.ErrorsExported"],
  Members: ["Member.Created", "Member.ContactNormalized", "Member.ProfileUpdated", "Member.StatusChanged", "Member.Archived", "Member.TemporaryCredentialReissued", "Member.ProfileUpdateRequested", "Member.ProfileUpdateApproved", "Member.ProfileUpdateRejected", "ProfilePicture.Changed", "ProfilePicture.Removed"],
  Reports: ["Report.Exported"],
  Roles: ["Role.Assigned", "Role.Revoked", "SocietyRolePermissions.Changed"],
  Societies: ["Society.Created", "Society.CodeAssigned", "Society.LoanBalanceSettingsUpdated"],
};

export const AUDIT_TRAIL_FALLBACK_SERVICES: AuditTrailServiceOption[] = Object.keys(AUDIT_TRAIL_CATALOG_FALLBACK)
  .sort()
  .map((key) => ({ key, name: key.replace(/([a-z])([A-Z])/g, "$1 $2") }));

export interface AuditTrailPage {
  items: AuditTrailEntry[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AuditTrailFilters {
  societyId?: string;
  owningService?: string;
  action?: string;
  actorUserId?: string;
  memberId?: string;
  fromUtc?: string;
  toUtc?: string;
  search?: string;
}

export function listAuditTrailServices() {
  return apiGet<ApiEnvelope<AuditTrailServiceOption[]>>("/api/v1/audit-trail/services");
}

export function listAuditTrailActions(owningService?: string) {
  const params = owningService ? `?owningService=${encodeURIComponent(owningService)}` : "";
  return apiGet<ApiEnvelope<{ owningService: string | null; actions: string[] }>>(`/api/v1/audit-trail/actions${params}`);
}

export function listAuditTrail(filters: AuditTrailFilters = {}, pageNumber = 1, pageSize = 25) {
  const params = new URLSearchParams({
    pageNumber: String(pageNumber),
    pageSize: String(pageSize),
  });
  for (const [key, value] of Object.entries(filters)) {
    if (value?.trim()) params.set(key, value.trim());
  }
  return apiGet<ApiEnvelope<AuditTrailPage>>(`/api/v1/audit-trail?${params.toString()}`);
}
