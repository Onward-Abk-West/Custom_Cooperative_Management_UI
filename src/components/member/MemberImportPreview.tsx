"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { Pagination } from "@/components/ui/Pagination";
import { Button } from "@/components/ui/Button";
import { enrolmentDate } from "@/lib/member-profile";
import type { MemberImportPreviewData, MemberImportRowWarningData } from "@/lib/api/member-import";

const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(value);

export function ImportWarnings({ warnings, onEditRow, canEditRow, editingDisabled = false }: {
  warnings: MemberImportRowWarningData[]; onEditRow?: (rowNumber: number) => void;
  canEditRow?: (rowNumber: number) => boolean; editingDisabled?: boolean;
}) {
  if (!warnings.length) return null;
  return <details className="mt-5 rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4" open={warnings.length <= 5}>
    <summary className="cursor-pointer text-sm font-semibold text-heading">Rows with warnings ({warnings.length})</summary>
    <p className="my-3 text-xs text-brand-ink/65">These records can still be imported. Invalid or conflicting contact values may be omitted and require correction later.</p>
    <Table><TableHead><TableRow><TableHeaderCell>Row / member</TableHeaderCell><TableHeaderCell>Warning</TableHeaderCell>{onEditRow && <TableHeaderCell>Action</TableHeaderCell>}</TableRow></TableHead><TableBody>{warnings.map((row, index) => <TableRow key={`${row.rowNumber}-${index}`}>
      <TableCell><strong>{row.rowNumber}. {row.memberName || "Member"}</strong><span className="block text-xs text-brand-ink/55"><MembershipNumber value={row.membershipNumber} fallback="Membership number pending" template /></span></TableCell>
      <TableCell><ul className="space-y-1">{row.warnings.map((warning, i) => <li key={i}><span className="font-semibold">{warning.field === "MONTH & YEAR JOINED" ? "Enrolment date" : warning.field}:</span> {warning.message.replace(/Joining month and year/g, "Enrolment month and year")}</li>)}</ul></TableCell>
      {onEditRow && <TableCell><Button type="button" variant="outline" aria-label={`Edit warning row ${row.rowNumber}`} disabled={editingDisabled || canEditRow?.(row.rowNumber) === false} title={canEditRow?.(row.rowNumber) === false ? "Preview the workbook again to enable editing." : "Edit this row, then save and revalidate."} onClick={() => onEditRow(row.rowNumber)}>Edit and revalidate</Button></TableCell>}
    </TableRow>)}</TableBody></Table>
  </details>;
}

export function MemberImportPreview({ preview }: { preview: MemberImportPreviewData }) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const records = preview.validRecords;
  return <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
    <div className="mb-4"><p className="text-xs font-semibold uppercase tracking-widest text-brand-gold-dark">Review before importing</p><h2 className="mt-1 font-heading text-lg font-bold text-heading">Members and opening balances</h2><p className="mt-1 text-sm text-brand-ink/60">No member or balance records have been imported yet.</p></div>
    <details className="mb-5 rounded-xl border border-brand-line bg-brand-line/10 p-4" open><summary className="cursor-pointer text-sm font-semibold text-heading">Opening-balance totals</summary><dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">{Object.entries(preview.financialTotals).map(([category, total]) => <div key={category}><dt className="text-xs text-brand-ink/60">{category}</dt><dd className="mt-1 text-sm font-semibold tabular-nums">{money(total)}</dd></div>)}</dl></details>
    <Table><TableHead><TableRow><TableHeaderCell>Row / member</TableHeaderCell><TableHeaderCell>Membership no.</TableHeaderCell><TableHeaderCell>Contact</TableHeaderCell><TableHeaderCell>Enrolment date</TableHeaderCell><TableHeaderCell>Opening balances</TableHeaderCell></TableRow></TableHead><TableBody>{records.slice((page - 1) * size, page * size).map((member) => <TableRow key={member.rowNumber}>
      <TableCell><span className="text-xs text-brand-ink/50">Row {member.rowNumber}</span><strong className="block">{member.name}</strong></TableCell><TableCell><MembershipNumber value={member.membershipNumber} template /></TableCell>
      <TableCell><span className="block break-all">{member.email || "Email not recorded"}</span><span className="text-xs text-brand-ink/60">{member.phoneNumber || "Phone not recorded"}</span></TableCell>
      <TableCell>{enrolmentDate(member.joiningMonth, member.joiningYear)}</TableCell><TableCell><details><summary className="cursor-pointer text-brand-green-deep">View balances</summary><dl className="mt-2 space-y-1 text-xs">{Object.entries(member.openingBalances).map(([category, amount]) => <div key={category} className="flex justify-between gap-3"><dt>{category}</dt><dd className="tabular-nums">{money(amount)}</dd></div>)}</dl></details></TableCell>
    </TableRow>)}</TableBody></Table>
    {!records.length && <p className="my-5 text-sm text-status-bad">No valid member records are available for confirmation. Correct the rows above and save to revalidate, or upload a corrected workbook.</p>}
    <div className="mt-4"><Pagination pageNumber={page} pageSize={size} totalCount={records.length} totalPages={Math.max(1, Math.ceil(records.length / size))} onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1); }} /></div>
  </section>;
}
