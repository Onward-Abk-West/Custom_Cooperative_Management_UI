"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from "@/components/ui/Table";
import { FINANCIAL_CATEGORIES } from "@/lib/api/financial-transactions";
import type { MemberImportEditableRow, MemberImportPreviewData, MemberImportRowEdit } from "@/lib/api/member-import";
import { buildImportValidationIndex, currentEnrolmentMonth, enrolmentMonthForApi, enrolmentMonthValue, validateImportRow } from "@/lib/import-row-validation";
import { ImportValidationBadge } from "@/components/member/ImportValidationBadge";

export function MemberImportRowEditor({ preview, disabled, onEdit }: {
  preview: MemberImportPreviewData; disabled: boolean;
  onEdit: (rowNumber: number) => void;
}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const rows = preview.editableRows ?? [];
  const issueRows = new Set([...preview.summary.rowErrors, ...preview.summary.rowWarnings].map((row) => row.rowNumber));
  const visible = issuesOnly ? rows.filter((row) => issueRows.has(row.rowNumber)) : rows;
  if (!rows.length) return <p role="status" className="rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4 text-sm text-brand-ink/80">In-app editing is unavailable for this preview. Preview the workbook again. If editing remains unavailable, contact support before importing.</p>;
  return <section className="min-w-0 rounded-2xl border border-brand-line bg-surface-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div>
      <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold-dark">Correct before importing</p>
      <h2 className="mt-1 font-heading text-lg font-bold text-heading">Edit workbook rows</h2>
      <p className="mt-1 text-sm text-brand-ink/60">Correct rejected rows or warnings here. Saving revalidates every row and refreshes the summary. Your original Excel file stays unchanged.</p>
    </div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={issuesOnly} disabled={disabled} onChange={(e) => { setIssuesOnly(e.target.checked); setPage(1); }} className="accent-brand-green" />Only rows with issues</label></div>
    <div className="mt-4"><Table><TableHead><TableRow><TableHeaderCell>Row</TableHeaderCell><TableHeaderCell>Member</TableHeaderCell><TableHeaderCell>Template no.</TableHeaderCell><TableHeaderCell>Validation</TableHeaderCell><TableHeaderCell>Action</TableHeaderCell></TableRow></TableHead><TableBody>{visible.slice((page - 1) * size, page * size).map((row) => {
      const errors = preview.summary.rowErrors.find((item) => item.rowNumber === row.rowNumber);
      const warnings = preview.summary.rowWarnings.find((item) => item.rowNumber === row.rowNumber);
      return <TableRow key={row.rowNumber}><TableCell>{row.rowNumber}</TableCell><TableCell className="font-semibold">{row.name || "Name missing"}</TableCell><TableCell>{row.membershipNumber || "Missing"}</TableCell><TableCell><div className="flex flex-wrap gap-2">
        {errors && <ImportValidationBadge rowNumber={row.rowNumber} label="Rejected" bad issues={errors.errors?.length ? errors.errors : errors.reasons.map((message) => ({ field: "Row", message }))} />}
        {warnings && <ImportValidationBadge rowNumber={row.rowNumber} label={`${warnings.warnings.length} warning${warnings.warnings.length === 1 ? "" : "s"}`} issues={warnings.warnings} />}
        {!errors && !warnings && <span className="text-xs font-semibold text-brand-green">Ready</span>}
      </div></TableCell><TableCell><Button type="button" variant="outline" disabled={disabled} onClick={() => onEdit(row.rowNumber)}>Edit row {row.rowNumber}</Button></TableCell></TableRow>;
    })}</TableBody></Table></div>
    {!visible.length && <p className="py-5 text-sm text-brand-green">No rows match this filter.</p>}
    <div className="mt-4"><Pagination pageNumber={page} pageSize={size} totalCount={visible.length} totalPages={Math.max(1, Math.ceil(visible.length / size))} onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1); }} /></div>
  </section>;
}

export function MemberImportRowDialog({ row, preview, onClose, onSave }: {
  row: MemberImportEditableRow; preview: MemberImportPreviewData;
  onClose: () => void; onSave: (row: MemberImportRowEdit) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const monthInput = useRef<HTMLInputElement>(null);
  const originalMonth = enrolmentMonthValue(row.enrolmentDate);
  const [draft, setDraft] = useState<MemberImportRowEdit>({ ...row, enrolmentDate: originalMonth ? enrolmentMonthForApi(originalMonth) : row.enrolmentDate, openingBalances: { ...row.openingBalances } });
  const [changedFields, setChangedFields] = useState<Set<string>>(() => new Set(originalMonth && enrolmentMonthForApi(originalMonth) !== row.enrolmentDate ? ["ENROLMENT DATE"] : []));
  const [monthIncomplete, setMonthIncomplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => { element?.close(); document.body.style.overflow = overflow; };
  }, []);
  const errors = preview.summary.rowErrors.find((item) => item.rowNumber === row.rowNumber);
  const warnings = preview.summary.rowWarnings.find((item) => item.rowNumber === row.rowNumber);
  const serverMessages = [...(errors?.errors ?? []).map((item) => ({ ...item, bad: true })), ...(warnings?.warnings ?? []).map((item) => ({ ...item, bad: false }))].map((item) => ({ ...item, field: item.field === "MONTH & YEAR JOINED" ? "ENROLMENT DATE" : item.field }));
  const validationIndex = useMemo(() => buildImportValidationIndex(preview.editableRows ?? []), [preview.editableRows]);
  const liveMessages = validateImportRow(draft, validationIndex);
  if (monthIncomplete) liveMessages.push({ field: "ENROLMENT DATE", message: "Choose both a month and a four-digit year.", bad: true });
  const localFields = new Set<string>(["NAME", "MEM NO", "EMAIL ADDRESS", "PHONE NUMBERS", "ENROLMENT DATE", ...FINANCIAL_CATEGORIES]);
  const messages = [...liveMessages, ...serverMessages.filter((item) => !changedFields.has(item.field) && !liveMessages.some((live) => live.field === item.field) && (!localFields.has(item.field) || /already exists|already registered|unavailable|conflict|duplicat/i.test(item.message)))];
  const errorCount = messages.filter((item) => item.bad).length;
  function changed(field: string) { setChangedFields((current) => new Set(current).add(field)); setError(null); }
  function field(id: string, label: string, value: string | null | undefined, onChange: (value: string) => void, apiField: string, inputMode?: "decimal" | "numeric" | "email" | "tel", maxLength = 320) {
    const issues = messages.filter((item) => item.field === apiField);
    const firstError = issues.find((item) => item.bad);
    const remaining = issues.filter((item) => item !== firstError);
    return <div key={id} aria-live="polite"><Input id={id} label={label} value={value ?? ""} onChange={(e) => { changed(apiField); onChange(e.target.value); }} disabled={saving} inputMode={inputMode} maxLength={maxLength} error={firstError?.message} aria-describedby={[firstError ? `${id}-error` : "", remaining.length ? `${id}-issues` : ""].filter(Boolean).join(" ") || undefined} />
      {remaining.length > 0 && <ul id={`${id}-issues`} className="mt-1 space-y-1 text-xs">{remaining.map((item, index) => <li key={index} className={item.bad ? "text-status-bad" : "text-brand-gold-dark"}>{item.message}</li>)}</ul>}</div>;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (errorCount) { setError("Correct the highlighted inputs before saving."); dialog.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus(); return; }
    setSaving(true); setError(null);
    try { await onSave(draft); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save this row. Please try again."); }
    finally { setSaving(false); }
  }
  return <dialog ref={dialog} aria-labelledby="edit-import-row" onCancel={(e) => { e.preventDefault(); if (!saving) onClose(); }} className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-brand-line bg-brand-cream p-5 text-brand-ink shadow-2xl backdrop:bg-black/60 sm:p-6">
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-3"><div><h2 id="edit-import-row" className="font-heading text-xl font-bold text-heading">Edit row {row.rowNumber}</h2><p className="mt-1 text-sm text-brand-ink/60">Inputs are checked as you type. Save to recheck the whole preview and registered contacts.</p></div><Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Close</Button></header>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("import-edit-name", "Full name", draft.name, (value) => setDraft((current) => ({ ...current, name: value })), "NAME", undefined, 200)}
        {field("import-edit-number", "Membership number (template)", draft.membershipNumber, (value) => setDraft((current) => ({ ...current, membershipNumber: value })), "MEM NO", "numeric", 64)}
        {field("import-edit-email", "Email address", draft.email, (value) => setDraft((current) => ({ ...current, email: value })), "EMAIL ADDRESS", "email")}
        {field("import-edit-phone", "Phone number", draft.phoneNumber, (value) => setDraft((current) => ({ ...current, phoneNumber: value })), "PHONE NUMBERS", "tel", 64)}
        <div className="sm:col-span-2" aria-live="polite">
          <div className="flex flex-wrap items-start gap-2"><div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <Input ref={monthInput} id="import-edit-enrolment" label="Enrolment date" type="month" min="1900-01" max={currentEnrolmentMonth()} value={enrolmentMonthValue(draft.enrolmentDate) ?? ""} disabled={saving} error={messages.find((item) => item.field === "ENROLMENT DATE" && item.bad)?.message} onChange={(event) => { changed("ENROLMENT DATE"); setMonthIncomplete(event.currentTarget.validity.badInput); setDraft((current) => ({ ...current, enrolmentDate: enrolmentMonthForApi(event.target.value) })); }} />
          </div><Button type="button" variant="outline" className="sm:mt-6" disabled={saving} aria-label="Open enrolment month picker" onClick={() => { try { if (monthInput.current?.showPicker) monthInput.current.showPicker(); else monthInput.current?.focus(); } catch { monthInput.current?.focus(); } }}>Choose month</Button><Button type="button" variant="ghost" className="sm:mt-6" disabled={saving} onClick={() => { changed("ENROLMENT DATE"); setMonthIncomplete(false); setDraft((current) => ({ ...current, enrolmentDate: "" })); }}>Clear date</Button></div>
          {messages.filter((item) => item.field === "ENROLMENT DATE" && !item.bad).map((item, index) => <p key={index} className="mt-1 text-xs text-brand-gold-dark">{item.message}</p>)}
          {originalMonth === null && <p className="mt-1 break-words text-xs text-brand-ink/60">Original spreadsheet value: {row.enrolmentDate}</p>}
          <p className="mt-1 text-xs text-brand-ink/60">Select only a month and year, with no day. Clear the date if it is unknown.</p>
        </div>
      </div>
      <p className="-mt-2 text-xs text-brand-ink/60">Use the numeric membership number, e.g. 1. Blank contacts and dates may remain as warnings.</p>
      <fieldset><legend className="font-heading font-bold text-heading">Opening balances (₦)</legend><p className="mt-1 text-xs text-brand-ink/60">Blank and zero cells create zero-value opening balances.</p><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{FINANCIAL_CATEGORIES.map((category, index) => field(`import-edit-balance-${index}`, category, draft.openingBalances[category], (value) => setDraft((current) => ({ ...current, openingBalances: { ...current.openingBalances, [category]: value } })), category, "decimal", 64))}</div></fieldset>
      {errors?.reasons?.length && !errors.errors?.length ? <ul className="text-sm text-status-bad">{errors.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : null}
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
      <footer className="border-t border-brand-line pt-4"><p role="status" className={`mb-3 text-sm ${errorCount ? "text-status-bad" : "text-brand-green"}`}>{errorCount ? `Correct ${errorCount} input ${errorCount === 1 ? "error" : "errors"} before saving.` : "No input errors. Ready to save and revalidate."}</p><div className="flex flex-wrap gap-3"><Button disabled={saving || errorCount > 0}>{saving ? "Revalidating…" : "Save and revalidate"}</Button><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel changes</Button></div></footer>
    </form>
  </dialog>;
}
