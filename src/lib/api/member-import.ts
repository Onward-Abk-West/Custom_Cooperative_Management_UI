import { apiDownload, apiFetch, apiPost, type ApiEnvelope, type DownloadedFile } from "@/lib/api-client";
import { FINANCIAL_CATEGORIES } from "@/lib/api/financial-transactions";

/**
 * One-time onboarding import of a new society's existing member roster
 * and opening balances from an .xlsx workbook. Matches AbkWestCoop.Api's
 * DeveloperSuperadminMemberImportsController (it replaced the earlier
 * `/imports/dgt` route — that URL no longer exists) and
 * DeveloperSuperadminImportErrorsController. Developer Superadmin only.
 *
 * After this, members and their financial records are created by hand
 * (Members / Financial Records), so this is not a recurring tool.
 *
 * Preconditions the backend enforces (each a distinct 4xx code):
 *  - the society must already have a code (409 SOCIETY_CODE_REQUIRED) —
 *    see assignSocietyCode in societies.ts;
 *  - its membership-number sequence must be initialised
 *    (409 MEMBERSHIP_SEQUENCE_REQUIRED);
 *  - the same workbook (by checksum) can be imported successfully only
 *    once per society (409 MEMBER_IMPORT_ALREADY_COMPLETED);
 *  - the workbook must match the fixed layout below
 *    (400 INVALID_MEMBER_IMPORT_WORKBOOK, with the reasons in `message`).
 *
 * A bad *row* never fails the import: it is rejected on its own and
 * reported in `rowErrors` (and downloadable as a spreadsheet), while the
 * valid rows are still created. Responds 201 either way.
 */

/** The fixed workbook layout MemberImportWorkbookParser requires. */
export const MEMBER_IMPORT_WORKBOOK_SPEC = {
  sheetName: "Sheet1",
  headerRow: 2,
  firstDataRow: 3,
  minimumColumnCount: 18,
  maximumColumnCount: 21,
  identityColumns: ["S/N", "NAME", "MEM NO"],
  financialColumns: FINANCIAL_CATEGORIES,
  optionalColumns: ["EMAIL ADDRESS", "PHONE NUMBERS", "ENROLMENT DATE"],
} as const;

export interface MemberImportRowErrorData {
  rowNumber: number;
  serialNumber: string | null;
  membershipNumber?: string | null;
  memberName?: string | null;
  errors?: MemberImportFieldErrorData[];
  reasons: string[];
}

export interface MemberImportFieldErrorData {
  field: string;
  message: string;
}

/** Matches AbkWestCoop.Contracts.Imports.Responses.MemberImportResponseData. */
export interface MemberImportResultData {
  importId: string;
  societyId: string;
  totalRows: number;
  importedRows: number;
  rejectedRows: number;
  membersCreated: number;
  financialRecordsCreated: number;
  rowErrors: MemberImportRowErrorData[];
  rowWarnings: MemberImportRowWarningData[];
}

export interface MemberImportRowWarningData {
  rowNumber: number; serialNumber: string | null; membershipNumber: string | null;
  memberName: string | null; warnings: MemberImportFieldErrorData[];
}

export interface MemberImportPreviewData {
  previewId: string; societyId: string; confirmationExpiresAtUtc: string;
  confirmationToken: string; summary: MemberImportResultData;
  financialTotals: Record<string, number>;
  editableRows?: MemberImportEditableRow[] | null;
  validRecords: { rowNumber: number; name: string; membershipNumber: string;
    email: string | null; phoneNumber: string | null; joiningMonth: number | null;
    joiningYear: number | null; openingBalances: Record<string, number> }[];
}

export interface MemberImportRowEdit {
  rowNumber: number; name: string | null; membershipNumber: string | null;
  email: string | null; phoneNumber: string | null; enrolmentDate: string | null;
  openingBalances: Record<string, string | null>;
}

export interface MemberImportEditableRow extends MemberImportRowEdit {
  serialNumber: string | null;
}

export function revalidateMemberImport(societyId: string, previewId: string,
  confirmationToken: string, rows: MemberImportRowEdit[]) {
  return apiPost<ApiEnvelope<MemberImportPreviewData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/imports/members/previews/${previewId}/revalidate`,
    { confirmationToken, rows }
  );
}

export function previewMemberImport(societyId: string, file: File, transactionDate: string) {
  const body = new FormData(); body.set("file", file); body.set("transactionDate", transactionDate);
  return apiFetch<ApiEnvelope<MemberImportPreviewData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/imports/members/preview`,
    { method: "POST", body }
  );
}

export function confirmMemberImport(societyId: string, previewId: string, confirmationToken: string) {
  return apiPost<ApiEnvelope<MemberImportResultData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/imports/members/previews/${previewId}/confirm`,
    { confirmationToken }
  );
}

/**
 * POST /api/v1/developer-superadmin/societies/{societyId}/imports/members
 *
 * multipart/form-data, not JSON — hence apiFetch directly rather than
 * apiPost (apiFetch deliberately leaves Content-Type to the browser for
 * a FormData body so the multipart boundary is attached).
 * transactionDate must be yyyy-MM-dd, which <input type="date"> yields.
 */
export function importMembers(societyId: string, file: File, transactionDate: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("transactionDate", transactionDate);
  return apiFetch<ApiEnvelope<MemberImportResultData>>(
    `/api/v1/developer-superadmin/societies/${societyId}/imports/members`,
    { method: "POST", body: form }
  );
}

/**
 * GET .../societies/{societyId}/imports/{importId}/errors/export — an
 * .xlsx of every rejected row. Resolves null when the import had no
 * errors (204). Throws ApiError 409 MEMBER_IMPORT_ERROR_DETAILS_UNAVAILABLE
 * for an old import that rejected rows before details were recorded.
 */
export function downloadMemberImportErrors(
  societyId: string,
  importId: string
): Promise<DownloadedFile | null> {
  return apiDownload(
    `/api/v1/developer-superadmin/societies/${societyId}/imports/${importId}/errors/export`
  );
}
