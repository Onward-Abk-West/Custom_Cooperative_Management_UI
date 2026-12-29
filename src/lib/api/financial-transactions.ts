import { apiDownload, apiFetch, apiGet, apiPost, apiPut, type ApiEnvelope, type DownloadedFile } from "@/lib/api-client";
import type { Role } from "@/lib/roles";

export const FINANCIAL_CATEGORIES = [
  "Shares", "Savings", "Normal Loan", "Car Loan", "Car Loan Savings",
  "Building Loan", "B. Loan Savings", "Okada Loan", "Okada Loan Savings",
  "Kasolayo", "Special Savings", "Land Savings", "Household", "Education Loan", "Furniture Loan",
  "Loan Repayment",
] as const;
export type FinancialCategory = (typeof FINANCIAL_CATEGORIES)[number];
export type PaymentMethod = "Cash" | "Transfer";

export interface CreatedFinancialTransactionData {
  id: string; societyId: string; memberId: string; category: string; amount: number;
  transactionDate: string; createdByUserId: string; createdAtUtc: string;
  version: number; referenceNumber: string | null; paymentMethod: PaymentMethod | null;
}
export type UpdatedFinancialTransactionData = CreatedFinancialTransactionData;

export interface FinancialTransactionListItem extends CreatedFinancialTransactionData {
  memberName: string;
  membershipNumber: string | null;
}
export interface FinancialTransactionListData {
  items: FinancialTransactionListItem[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
export interface FinancialTransactionFilters {
  memberId?: string;
  startDate?: string;
  endDate?: string;
  minimumAmount?: string;
  maximumAmount?: string;
  category?: FinancialCategory | "";
  search?: string;
}

export function listFinancialTransactions(role: Role, societyId: string, filters: FinancialTransactionFilters, pageNumber: number, pageSize: number) {
  const params = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) });
  if (filters.memberId) params.set("memberId", filters.memberId);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  if (filters.minimumAmount) params.set("minimumAmount", filters.minimumAmount);
  if (filters.maximumAmount) params.set("maximumAmount", filters.maximumAmount);
  if (filters.category) params.set("category", filters.category);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  const path = role === "member"
    ? "/api/v1/members/me/financial-records"
    : role === "developer_superadmin"
    ? `/api/v1/developer-superadmin/societies/${societyId}/financial-records/transactions`
    : role === "onward_superadmin"
      ? `/api/v1/onward-superadmin/societies/${societyId}/financial-records/transactions`
      : "/api/v1/financial-records/transactions";
  return apiGet<ApiEnvelope<FinancialTransactionListData>>(`${path}?${params.toString()}`);
}

export interface MonthlyImportPreviewItem {
  rowNumber: number;
  /** ASP.NET serializes this enum as its numeric value by default. */
  kind: 0 | 1 | 2 | 3 | 4 | "New" | "Update" | "Unchanged" | "PotentialDuplicate" | "Invalid";
  membershipNumber: string;
  referenceNumber: string | null;
  category: string | null;
  loanCategory: string | null;
  amount: number;
  transactionDate: string;
  paymentMethod: PaymentMethod | null;
  warnings: string[];
}
export interface MonthlyImportPreviewData {
  success: boolean; code: string; previewId: string | null; periodId: string | null;
  confirmationToken: string | null; expiresAtUtc: string | null; items: MonthlyImportPreviewItem[];
}
export interface MonthlyImportExecutionData {
  success: boolean; code: string; created: number; updated: number; skipped: number;
}

function monthlyImportPath(societyId: string) {
  return `/api/v1/superadmin/societies/${societyId}/monthly-financial-imports`;
}

export function downloadMonthlyFinancialTemplate(societyId: string): Promise<DownloadedFile | null> {
  return apiDownload(`${monthlyImportPath(societyId)}/template`);
}

export function previewMonthlyFinancialImport(societyId: string, file: File, startDate: string, endDate: string) {
  const body = new FormData();
  body.set("file", file);
  body.set("startDate", startDate);
  body.set("endDate", endDate);
  return apiFetch<MonthlyImportPreviewData>(`${monthlyImportPath(societyId)}/preview`, {
    method: "POST", body,
  });
}

export function confirmMonthlyFinancialImport(societyId: string, previewId: string, confirmationToken: string) {
  return apiPost<{ success: boolean; code: string }>(`${monthlyImportPath(societyId)}/${previewId}/confirm`, {
    confirmationToken, acceptPotentialDuplicates: false,
  });
}

export function executeMonthlyFinancialImport(societyId: string, previewId: string, confirmationToken: string) {
  return apiPost<MonthlyImportExecutionData>(`${monthlyImportPath(societyId)}/${previewId}/import`, {
    confirmationToken,
  });
}

export function completeMonthlyFinancialPeriod(societyId: string, periodId: string) {
  return apiPost<{ success: boolean; code: string }>(`${monthlyImportPath(societyId)}/periods/${periodId}/complete`);
}

export function reopenMonthlyFinancialPeriod(societyId: string, periodId: string, reason: string) {
  return apiPost<{ success: boolean; code: string }>(`${monthlyImportPath(societyId)}/periods/${periodId}/reopen`, { reason });
}

/** POST /api/v1/admin/financial-transactions — Admin, own society implied. */
export function createFinancialTransactionAsAdmin(
  memberId: string, category: FinancialCategory, amount: number, transactionDate: string,
  referenceNumber: string, paymentMethod: PaymentMethod | ""
) {
  return apiPost<ApiEnvelope<CreatedFinancialTransactionData>>("/api/v1/admin/financial-transactions", {
    MemberId: memberId, Category: category, Amount: amount, TransactionDate: transactionDate,
    ReferenceNumber: referenceNumber || null, PaymentMethod: paymentMethod || null,
  });
}

/** POST /api/v1/developer-superadmin/societies/{societyId}/financial-transactions. */
export function createFinancialTransactionForSociety(
  societyId: string, memberId: string, category: FinancialCategory, amount: number,
  transactionDate: string, referenceNumber: string, paymentMethod: PaymentMethod | ""
) {
  return apiPost<ApiEnvelope<CreatedFinancialTransactionData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/financial-transactions`, {
      MemberId: memberId, Category: category, Amount: amount, TransactionDate: transactionDate,
      ReferenceNumber: referenceNumber || null, PaymentMethod: paymentMethod || null,
    }
  );
}

export function updateFinancialTransactionAsAdmin(
  transactionId: string, category: FinancialCategory, amount: number, transactionDate: string,
  version: number, referenceNumber: string, paymentMethod: PaymentMethod | "", correctionReason?: string
) {
  return apiPut<ApiEnvelope<UpdatedFinancialTransactionData>>(
    `/api/v1/admin/financial-transactions/${transactionId}`, {
      Category: category, Amount: amount, TransactionDate: transactionDate, Version: version,
      ReferenceNumber: referenceNumber || null, PaymentMethod: paymentMethod || null,
      CorrectionReason: correctionReason?.trim() || undefined,
    }
  );
}

export function updateFinancialTransactionForSociety(
  societyId: string, transactionId: string, category: FinancialCategory, amount: number,
  transactionDate: string, version: number, referenceNumber: string, paymentMethod: PaymentMethod | "", correctionReason?: string
) {
  return apiPut<ApiEnvelope<UpdatedFinancialTransactionData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/financial-transactions/${transactionId}`, {
      Category: category, Amount: amount, TransactionDate: transactionDate, Version: version,
      ReferenceNumber: referenceNumber || null, PaymentMethod: paymentMethod || null,
      CorrectionReason: correctionReason?.trim() || undefined,
    }
  );
}
