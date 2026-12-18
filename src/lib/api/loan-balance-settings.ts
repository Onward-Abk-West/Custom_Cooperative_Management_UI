import { apiGet, apiPut, type ApiEnvelope } from "@/lib/api-client";

export const DEFAULT_LOAN_BALANCE_CATEGORIES = ["Car Loan", "Building Loan", "Normal Loan"];
export interface LoanBalanceSettingsData { societyId: string; categories: string[]; version: number; availableCategories: string[] }
export function getLoanBalanceSettings(societyId: string) {
  return apiGet<ApiEnvelope<LoanBalanceSettingsData>>(`/api/v1/societies/${societyId}/loan-balance-settings`);
}
export function updateLoanBalanceSettings(societyId: string, categories: string[], version: number) {
  return apiPut<ApiEnvelope<LoanBalanceSettingsData>>(`/api/v1/societies/${societyId}/loan-balance-settings`, { categories, version });
}
