import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { FINANCIAL_CATEGORIES } from "@/lib/api/financial-transactions";
import { completeMemberName } from "@/lib/member-profile";
import type { MemberImportRowEdit } from "@/lib/api/member-import";

export interface ImportFieldIssue { field: string; message: string; bad: boolean }
type ImportValidationIndex = Record<"numbers" | "emails" | "phones" | "names", Map<string, Set<number>>>;

export function buildImportValidationIndex(rows: MemberImportRowEdit[]): ImportValidationIndex {
  const index: ImportValidationIndex = { numbers: new Map(), emails: new Map(), phones: new Map(), names: new Map() };
  for (const row of rows) {
    const number = row.membershipNumber?.trim() ?? "";
    const entries: [keyof ImportValidationIndex, string | null | undefined][] = [
      ["numbers", /^\d+(?:\.0+)?$/.test(number) ? String(Number(number)) : null],
      ["emails", row.email?.trim().toLowerCase()], ["phones", normalizedImportPhone(row.phoneNumber)],
      ["names", row.name?.trim().replace(/\s+/g, " ").toUpperCase()]
    ];
    for (const [field, key] of entries) if (key) {
      if (!index[field].has(key)) index[field].set(key, new Set());
      index[field].get(key)!.add(row.rowNumber);
    }
  }
  return index;
}

const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Parse explicit month/year formats only; never infer an ambiguous day/date. */
export function enrolmentMonthValue(value?: string | null): string | null {
  const text = value?.trim() ?? "";
  if (!text) return "";
  let year: string; let month: number;
  let match = /^(\d{4})-(\d{2})$/.exec(text);
  if (match) { year = match[1]; month = Number(match[2]); }
  else if ((match = /^(\d{1,2})\/(\d{4})$/.exec(text))) { year = match[2]; month = Number(match[1]); }
  else if ((match = /^([a-z]+)[,\s]*(\d{4})$/i.exec(text))) {
    year = match[2];
    month = months.findIndex((name) => name === match![1].toLowerCase() || name.slice(0, 3) === match![1].toLowerCase()) + 1;
  } else return null;
  return month >= 1 && month <= 12 && Number(year) >= 1 ? `${year}-${String(month).padStart(2, "0")}` : null;
}

export function enrolmentMonthForApi(value: string) {
  return value ? `${value.slice(5, 7)}/${value.slice(0, 4)}` : "";
}

export function currentEnrolmentMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find((part) => part.type === "year")!.value}-${parts.find((part) => part.type === "month")!.value}`;
}

export function normalizedImportPhone(value?: string | null) {
  const text = value?.trim() ?? "";
  if (!/^[+\d ().-]+$/.test(text) || (text.match(/\+/g)?.length ?? 0) > 1 || (text.includes("+") && !text.startsWith("+"))) return null;
  let compact = text.replace(/[ ().-]/g, "");
  if (compact.startsWith("234")) compact = `+${compact}`;
  const parsed = parsePhoneNumberFromString(compact, "NG");
  return parsed?.isValid() ? parsed.number : null;
}

export function importFieldLabel(field: string) {
  return ({ NAME: "Full name", "MEM NO": "Membership number", "EMAIL ADDRESS": "Email address", "PHONE NUMBERS": "Phone number", "ENROLMENT DATE": "Enrolment date", "MONTH & YEAR JOINED": "Enrolment date" } as Record<string, string>)[field] ?? field;
}

function validEmail(value: string) {
  const parts = value.split("@");
  if (value.length > 320 || parts.length !== 2) return false;
  const [local, domain] = parts;
  return /^[^\s@<>(),;:"\\[\]]+$/.test(local) && !local.startsWith(".") && !local.endsWith(".") && !local.includes("..") &&
    domain.split(".").every((label) => /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u.test(label));
}

export function validateImportRow(row: MemberImportRowEdit, sourceRows: MemberImportRowEdit[] | ImportValidationIndex, maxMonth = currentEnrolmentMonth()): ImportFieldIssue[] {
  const issues: ImportFieldIssue[] = [];
  const add = (field: string, message: string, bad = true) => issues.push({ field, message, bad });
  const index = Array.isArray(sourceRows) ? buildImportValidationIndex(sourceRows) : sourceRows;
  const usedByOther = (field: keyof ImportValidationIndex, key: string) => [...(index[field].get(key) ?? [])].some((number) => number !== row.rowNumber);
  const name = row.name?.trim() ?? "";
  if (!name) add("NAME", "Enter the member's full name.");
  else if (name.length > 200) add("NAME", "Use 200 characters or fewer.");
  else if (!/^[\p{L}\s'.-]+$/u.test(name)) add("NAME", "Use letters, spaces, apostrophes, hyphens or periods; numbers are not allowed.");
  else if (!completeMemberName(name)) add("NAME", "Use at least two fully written names where known. This name may be imported with a warning.", false);
  if (name && usedByOther("names", name.replace(/\s+/g, " ").toUpperCase())) add("NAME", "Another row has this name. Verify that these are different members.", false);
  const number = row.membershipNumber?.trim() ?? "";
  if (!/^\d+$/.test(number) || Number(number) < 1 || Number(number) > 999999) add("MEM NO", "Enter a whole membership number from 1 to 999999, without the society prefix.");
  else if (usedByOther("numbers", String(Number(number)))) add("MEM NO", "This membership number is already used by another row in this preview.");
  const email = row.email?.trim() ?? "";
  if (email && !validEmail(email)) add("EMAIL ADDRESS", "Enter a valid email address, or clear it if unknown.");
  else if (email && usedByOther("emails", email.toLowerCase())) add("EMAIL ADDRESS", "This email is shared with another row and will be omitted on import unless corrected.", false);
  else if (!email) add("EMAIL ADDRESS", "No email recorded. Provide one if available.", false);
  const phone = row.phoneNumber?.trim() ?? "";
  const normalized = normalizedImportPhone(phone);
  if (phone && !normalized) add("PHONE NUMBERS", "Enter a valid Nigerian or international phone number, or clear it if unknown.");
  else if (normalized && usedByOther("phones", normalized)) add("PHONE NUMBERS", "This phone number is shared with another row and will be omitted on import unless corrected.", false);
  else if (!phone) add("PHONE NUMBERS", "No phone number recorded. Provide one if available.", false);
  const month = enrolmentMonthValue(row.enrolmentDate);
  if (month === null) add("ENROLMENT DATE", "Choose a month and year, or clear the date if unknown.");
  else if (!month) add("ENROLMENT DATE", "Enrolment month and year are not recorded. This may remain as a warning.", false);
  else if (month < "1900-01" || month > maxMonth) add("ENROLMENT DATE", "Choose a month between January 1900 and the current month.");
  for (const category of FINANCIAL_CATEGORIES) {
    const text = row.openingBalances[category]?.trim() ?? "";
    if (!text) continue;
    if (text.startsWith("-")) { add(category, "Amount cannot be negative. Use zero for an empty opening balance."); continue; }
    if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(text)) { add(category, "Enter a valid amount, for example 1250.50. Leave blank for zero."); continue; }
    const [whole, fraction = ""] = text.replace(/,/g, "").split(".");
    if ((whole.replace(/^0+/, "") || "0").length > 16) add(category, "Amount must not exceed 9,999,999,999,999,999.99.");
    else if (fraction.replace(/0+$/, "").length > 2) add(category, "Use no more than two decimal places.");
  }
  return issues;
}
