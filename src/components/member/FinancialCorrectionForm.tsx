"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";
import { confirmAction } from "@/lib/feedback";
import { FINANCIAL_CATEGORIES, updateFinancialTransactionAsAdmin, updateFinancialTransactionForSociety, type FinancialCategory, type FinancialTransactionListItem, type PaymentMethod, type UpdatedFinancialTransactionData } from "@/lib/api/financial-transactions";
import type { Role } from "@/lib/roles";

export function FinancialCorrectionForm({ transaction, role, onSaved, onCancel }: {
  transaction: FinancialTransactionListItem; role: Role;
  onSaved: (transaction: UpdatedFinancialTransactionData) => void; onCancel: () => void;
}) {
  const [category, setCategory] = useState(transaction.category);
  const [amount, setAmount] = useState(String(transaction.amount));
  const [date, setDate] = useState(transaction.transactionDate);
  const [reference, setReference] = useState(transaction.referenceNumber ?? "");
  const [method, setMethod] = useState<PaymentMethod | "">(transaction.paymentMethod ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(null);
    const value = Number(amount);
    if (amount.trim() === "" || !Number.isFinite(value) || value < 0) { setError("Enter a valid nonnegative amount."); return; }
    if (!await confirmAction("Save financial correction?", "This updates the existing entry and records the correction in the audit log.", "Save correction")) return;
    setBusy(true);
    try {
      const response = role === "developer_superadmin"
        ? await updateFinancialTransactionForSociety(transaction.societyId, transaction.id, category as FinancialCategory, value, date, transaction.version, reference, method, reason)
        : await updateFinancialTransactionAsAdmin(transaction.id, category as FinancialCategory, value, date, transaction.version, reference, method, reason);
      if (!response.success || !response.data) throw new Error(response.message || "Could not save the correction.");
      onSaved(response.data);
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { code?: string } | null)?.code : undefined;
      const conflict = code === "FINANCIAL_TRANSACTION_CONFLICT";
      setStale(conflict);
      setError(conflict ? "This entry changed while you were editing. Close this form and refresh the transaction list before trying again." : err instanceof Error ? err.message : "Could not reach the server.");
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-5 flex flex-col gap-3 border-t border-brand-line pt-4">
    <h3 className="font-heading font-bold text-heading">Correct this entry</h3>
    <label className="text-sm font-semibold text-heading" htmlFor="correction-category">Category</label><select id="correction-category" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy} className="rounded-xl border border-brand-line bg-surface-card p-3 text-sm">{!FINANCIAL_CATEGORIES.some((value) => value === category) && <option value={category}>{category}</option>}{FINANCIAL_CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select>
    <Input id="correction-amount" label="Amount (₦)" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required disabled={busy} />
    <p className="text-xs text-brand-ink/60">Zero is permitted only for imported opening balances. Other transactions must remain positive.</p>
    <Input id="correction-date" label="Transaction date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={busy} />
    <Input id="correction-reference" label="Reference number (optional)" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} disabled={busy} />
    <label htmlFor="correction-method" className="text-sm font-semibold text-heading">Payment method</label><select id="correction-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | "")} className="rounded-xl border border-brand-line bg-surface-card p-3 text-sm" disabled={busy}><option value="">Not specified</option><option>Cash</option><option>Transfer</option></select>
    <label htmlFor="correction-reason" className="text-sm font-semibold text-heading">Correction reason (optional)</label><textarea id="correction-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} disabled={busy} className="rounded-xl border border-brand-line bg-brand-line/15 p-3 text-sm" />
    <p className="text-xs text-brand-ink/55">{reason.length}/500 characters. Record version {transaction.version}.</p>
    {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
    <div className="flex gap-2"><Button disabled={busy || stale}>{busy ? "Saving…" : "Save correction"}</Button><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button></div>
  </form>;
}
