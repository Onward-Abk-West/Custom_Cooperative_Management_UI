"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from "@/components/ui/Table";
import { FINANCIAL_CATEGORIES } from "@/lib/api/financial-transactions";
import type { MemberImportEditableRow, MemberImportPreviewData, MemberImportRowEdit } from "@/lib/api/member-import";

export function MemberImportRowEditor({ preview, disabled, onEditingChange, onSave }: {
  preview: MemberImportPreviewData; disabled: boolean;
  onEditingChange: (editing: boolean) => void; onSave: (row: MemberImportRowEdit) => Promise<void>;
}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [selected, setSelected] = useState<MemberImportEditableRow | null>(null);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const rows = preview.editableRows ?? [];
  const issueRows = new Set([...preview.summary.rowErrors, ...preview.summary.rowWarnings].map((row) => row.rowNumber));
  const visible = issuesOnly ? rows.filter((row) => issueRows.has(row.rowNumber)) : rows;
  function close() { setSelected(null); onEditingChange(false); }
  if (!rows.length) return <p className="rounded-xl border border-brand-line p-4 text-sm text-brand-ink/60">Preview the workbook again to enable in-app row corrections.</p>;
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
        {errors && <span className="rounded-full bg-status-bad/10 px-2.5 py-1 text-xs font-semibold text-status-bad">Rejected</span>}
        {warnings && <span className="rounded-full bg-brand-gold/15 px-2.5 py-1 text-xs font-semibold text-brand-gold-dark">{warnings.warnings.length} warning{warnings.warnings.length === 1 ? "" : "s"}</span>}
        {!errors && !warnings && <span className="text-xs font-semibold text-brand-green">Ready</span>}
      </div></TableCell><TableCell><Button type="button" variant="outline" disabled={disabled} onClick={() => { setSelected(row); onEditingChange(true); }}>Edit row {row.rowNumber}</Button></TableCell></TableRow>;
    })}</TableBody></Table></div>
    {!visible.length && <p className="py-5 text-sm text-brand-green">No rows match this filter.</p>}
    <div className="mt-4"><Pagination pageNumber={page} pageSize={size} totalCount={visible.length} totalPages={Math.max(1, Math.ceil(visible.length / size))} onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1); }} /></div>
    {selected && <RowDialog key={selected.rowNumber} row={selected} preview={preview} onClose={close} onSave={onSave} />}
  </section>;
}

function RowDialog({ row, preview, onClose, onSave }: {
  row: MemberImportEditableRow; preview: MemberImportPreviewData;
  onClose: () => void; onSave: (row: MemberImportRowEdit) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<MemberImportRowEdit>({ ...row, openingBalances: { ...row.openingBalances } });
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
  const messages = [...(errors?.errors ?? []).map((item) => ({ ...item, bad: true })), ...(warnings?.warnings ?? []).map((item) => ({ ...item, bad: false }))];
  function field(id: string, label: string, value: string | null | undefined, onChange: (value: string) => void, apiField: string, inputMode?: "decimal" | "numeric" | "email" | "tel", maxLength = 320) {
    const issues = messages.filter((item) => item.field === apiField || (apiField === "ENROLMENT DATE" && item.field === "MONTH & YEAR JOINED"));
    return <div key={id}><Input id={id} label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} disabled={saving} inputMode={inputMode} maxLength={maxLength} aria-invalid={issues.some((item) => item.bad) || undefined} aria-describedby={issues.length ? `${id}-issues` : undefined} />
      {issues.length > 0 && <ul id={`${id}-issues`} className="mt-1 space-y-1 text-xs">{issues.map((item, index) => <li key={index} className={item.bad ? "text-status-bad" : "text-brand-gold-dark"}>{item.message}</li>)}</ul>}</div>;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(null);
    try { await onSave(draft); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save this row. Please try again."); }
    finally { setSaving(false); }
  }
  return <dialog ref={dialog} aria-labelledby="edit-import-row" onCancel={(e) => { e.preventDefault(); if (!saving) onClose(); }} className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-brand-line bg-brand-cream p-5 text-brand-ink shadow-2xl backdrop:bg-black/60 sm:p-6">
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-3"><div><h2 id="edit-import-row" className="font-heading text-xl font-bold text-heading">Edit row {row.rowNumber}</h2><p className="mt-1 text-sm text-brand-ink/60">Messages reflect the last validation. Save to check your corrections.</p></div><Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Close</Button></header>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("import-edit-name", "Full name", draft.name, (value) => setDraft((current) => ({ ...current, name: value })), "NAME", undefined, 200)}
        {field("import-edit-number", "Membership number (template)", draft.membershipNumber, (value) => setDraft((current) => ({ ...current, membershipNumber: value })), "MEM NO", "numeric", 64)}
        {field("import-edit-email", "Email address", draft.email, (value) => setDraft((current) => ({ ...current, email: value })), "EMAIL ADDRESS", "email")}
        {field("import-edit-phone", "Phone number", draft.phoneNumber, (value) => setDraft((current) => ({ ...current, phoneNumber: value })), "PHONE NUMBERS", "tel", 64)}
        {field("import-edit-enrolment", "Enrolment date", draft.enrolmentDate, (value) => setDraft((current) => ({ ...current, enrolmentDate: value })), "ENROLMENT DATE", undefined, 64)}
      </div>
      <p className="-mt-2 text-xs text-brand-ink/60">Use the numeric membership number, e.g. 1. Enrolment date: MM/YYYY (02/2000), Feb 2000 or February 2000. Blank contacts and dates may remain as warnings.</p>
      <fieldset><legend className="font-heading font-bold text-heading">Opening balances (₦)</legend><p className="mt-1 text-xs text-brand-ink/60">Blank and zero cells create zero-value opening balances.</p><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{FINANCIAL_CATEGORIES.map((category, index) => field(`import-edit-balance-${index}`, category, draft.openingBalances[category], (value) => setDraft((current) => ({ ...current, openingBalances: { ...current.openingBalances, [category]: value } })), category, "decimal", 64))}</div></fieldset>
      {errors?.reasons?.length && !errors.errors?.length ? <ul className="text-sm text-status-bad">{errors.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul> : null}
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
      <footer className="flex flex-wrap gap-3 border-t border-brand-line pt-4"><Button disabled={saving}>{saving ? "Revalidating…" : "Save and revalidate"}</Button><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel changes</Button></footer>
    </form>
  </dialog>;
}
