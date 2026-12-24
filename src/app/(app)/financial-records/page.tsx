"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AmountInWords } from "@/components/money/AmountInWords";
import { Money } from "@/components/money/MoneyPopup";
import { ApiError, type ApiEnvelope } from "@/lib/api-client";
import {
  createFinancialTransactionAsAdmin,
  createFinancialTransactionForSociety,
  updateFinancialTransactionAsAdmin,
  updateFinancialTransactionForSociety,
  FINANCIAL_CATEGORIES,
  type CreatedFinancialTransactionData,
  type UpdatedFinancialTransactionData,
  type FinancialCategory,
  type PaymentMethod,
} from "@/lib/api/financial-transactions";
import { SocietyMemberPicker } from "@/components/member/SocietyMemberPicker";
import type { Role } from "@/lib/roles";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSociety } from "@/lib/society-context";
import { useMonthlyImportSchedule } from "@/lib/use-monthly-import-schedule";
import { confirmAction, showError, showSuccess } from "@/lib/feedback";
import { listLoans, recordLoanRepayment, type LoanItem } from "@/lib/api/loans";
import { getFinancialSummary } from "@/lib/api/financial-summary";
import { getLoanBalanceSettings } from "@/lib/api/loan-balance-settings";
import { useSocietyPermissions } from "@/lib/use-society-permissions";

const SHARES_CATEGORIES: FinancialCategory[] = ["Shares"];
const SAVINGS_CATEGORIES: FinancialCategory[] = ["Savings", "Car Loan Savings", "B. Loan Savings", "Okada Loan Savings", "Special Savings", "Land Savings"];
const OTHER_CATEGORIES: FinancialCategory[] = ["Kasolayo", "Household"];
const DEFAULT_LOAN_CATEGORIES: FinancialCategory[] = ["Normal Loan", "Car Loan", "Building Loan"];
type RecordGroup = "shares" | "savings" | "loans" | "other";

/** Record member transactions and correct the most recently created entry. */
export default function FinancialRecordsPage() {
  const { session } = useSessionInfo();
  const role = session?.role ?? null;
  const ownSocietyId = session?.societyId ?? "";
  const permissions = useSocietyPermissions(ownSocietyId, role === "admin" || role === "supervisor" || role === "president");
  const canCreate = role === "developer_superadmin" || ((role === "admin" || role === "supervisor" || role === "president") && permissions.hasPermission("financial.transactions.create"));
  const { schedule, duePeriods } = useMonthlyImportSchedule(ownSocietyId, role === "admin" && permissions.hasPermission("financial.import"));


  if (!role) {
    return <p className="text-sm text-brand-ink/60">Loading…</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading">Financial Records</h1>
        <p className="mt-1 text-sm text-brand-ink/60">
          Record a share, savings, loan or other transaction against a member&apos;s account.
        </p>
      </div>

      {role === "admin" && ownSocietyId && permissions.hasPermission("financial.import") && (
        <section className="max-w-3xl overflow-hidden rounded-xl border border-brand-line bg-surface-card">
          {duePeriods.length > 0 && (
            <div className="monthly-import-marquee border-b border-brand-gold/30 bg-brand-gold/15 px-3 py-2 text-xs font-semibold text-brand-ink" role="status" aria-live="polite">
              <div className="monthly-import-marquee__track">
                {[0, 1].map((copy) => (
                  <span key={copy} aria-hidden={copy === 1} className="px-6">
                    Monthly records are due for {duePeriods.map((period) => period.label).join(", ")}. Upload the transaction workbook now.
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-semibold text-heading">Monthly transaction import</p>
              {duePeriods.length > 0 ? (
                <p className="mt-1 text-xs text-brand-ink/65">Due: {duePeriods.map((period) => `${period.label} (by ${period.dueDate})`).join(" · ")}</p>
              ) : schedule?.configured ? (
                <p className="mt-1 text-xs text-brand-ink/65">Monthly submission window: days {schedule.windowStartDay}–{schedule.windowEndDay} for the previous month{schedule.repeatMonthly ? ", repeating monthly." : ". This is a one-time schedule."}</p>
              ) : (
                <p className="mt-1 text-xs text-brand-ink/65">The recurring import schedule has not been configured for this society yet.</p>
              )}
            </div>
            <Link href="/monthly-import" className="inline-flex items-center gap-2 rounded-full bg-brand-green px-4 py-2.5 text-sm font-semibold text-brand-cream transition hover:brightness-110">
              {duePeriods.length > 0 ? "Upload monthly records" : "Open monthly import"}
              {duePeriods.length > 0 && <span className="rounded-full bg-status-bad px-2 py-0.5 text-xs text-white">Due</span>}
            </Link>
          </div>
        </section>
      )}

      {canCreate && role !== "developer_superadmin" &&
        (ownSocietyId ? (
          <AdminTransactionCard societyId={ownSocietyId} />
        ) : (
          <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">
            Your society could not be determined from your session — try signing in again.
          </div>
        ))}

      {role === "developer_superadmin" && canCreate && <DeveloperTransactionSection />}

      {!canCreate && (
        <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">
          There is no financial-transactions action available for your role yet.
        </div>
      )}
    </div>
  );
}

function DeveloperTransactionSection() {
  const { societyId } = useSociety();
  if (!societyId) {
    return (
      <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">
        Choose a society from the sidebar switcher to record a transaction.
      </div>
    );
  }
  return (
    <TransactionForm key={societyId}
      societyId={societyId}
      role="developer_superadmin"
      create={(memberId, category, amount, transactionDate, referenceNumber, paymentMethod, loanId) =>
        loanId
          ? recordLoanRepayment("developer_superadmin", societyId, loanId, {
              amount, repaymentDate: transactionDate, idempotencyKey: crypto.randomUUID(),
              referenceNumber: referenceNumber || null, paymentMethod: paymentMethod || null,
            }).then((response) => ({ ...response, data: response.data ? {
              id: response.data.repaymentId, societyId, memberId, category, amount,
              transactionDate, createdByUserId: "", createdAtUtc: new Date().toISOString(),
              version: 1, referenceNumber: referenceNumber || null, paymentMethod: paymentMethod || null,
            } : null }))
          : createFinancialTransactionForSociety(societyId, memberId, category, amount, transactionDate, referenceNumber, paymentMethod)
      }
      update={(transactionId, category, amount, transactionDate, version, referenceNumber, paymentMethod, correctionReason) =>
        updateFinancialTransactionForSociety(
          societyId,
          transactionId,
          category,
          amount,
          transactionDate,
          version,
          referenceNumber,
          paymentMethod,
          correctionReason
        )
      }
    />
  );
}

function AdminTransactionCard({ societyId }: { societyId: string }) {
  return (
    <TransactionForm key={societyId}
      societyId={societyId}
      role="admin"
      create={(memberId, category, amount, transactionDate, referenceNumber, paymentMethod, loanId) =>
        loanId
          ? recordLoanRepayment("admin", societyId, loanId, {
              amount, repaymentDate: transactionDate, idempotencyKey: crypto.randomUUID(),
              referenceNumber: referenceNumber || null, paymentMethod: paymentMethod || null,
            }).then((response) => ({ ...response, data: response.data ? {
              id: response.data.repaymentId, societyId, memberId, category, amount,
              transactionDate, createdByUserId: "", createdAtUtc: new Date().toISOString(),
              version: 1, referenceNumber: referenceNumber || null, paymentMethod: paymentMethod || null,
            } : null }))
          : createFinancialTransactionAsAdmin(memberId, category, amount, transactionDate, referenceNumber, paymentMethod)
      }
      update={(transactionId, category, amount, transactionDate, version, referenceNumber, paymentMethod, correctionReason) =>
        updateFinancialTransactionAsAdmin(transactionId, category, amount, transactionDate, version, referenceNumber, paymentMethod, correctionReason)
      }
    />
  );
}

function TransactionForm({
  societyId,
  role,
  create,
  update,
}: {
  societyId: string;
  role: Role;
  create: (
    memberId: string,
    category: FinancialCategory,
    amount: number,
    transactionDate: string,
    referenceNumber: string,
    paymentMethod: PaymentMethod | ""
    , loanId?: string | null
  ) => Promise<ApiEnvelope<CreatedFinancialTransactionData>>;
  update: (
    transactionId: string,
    category: FinancialCategory,
    amount: number,
    transactionDate: string,
    version: number,
    referenceNumber: string,
    paymentMethod: PaymentMethod | "",
    correctionReason?: string
  ) => Promise<ApiEnvelope<UpdatedFinancialTransactionData>>;
}) {
  const [memberId, setMemberId] = useState("");
  const [recordGroup, setRecordGroup] = useState<RecordGroup>("shares");
  const [category, setCategory] = useState<FinancialCategory>(SHARES_CATEGORIES[0]);
  const [configuredLoanCategories, setConfiguredLoanCategories] = useState<FinancialCategory[]>(DEFAULT_LOAN_CATEGORIES);
  const [configuredSavingsCategories, setConfiguredSavingsCategories] = useState<FinancialCategory[]>(SAVINGS_CATEGORIES);
  const [amount, setAmount] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [loanId, setLoanId] = useState<string>("");
  const [memberLoans, setMemberLoans] = useState<LoanItem[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedFinancialTransactionData | null>(null);

  const groupCategories: Record<RecordGroup, FinancialCategory[]> = {
    shares: SHARES_CATEGORIES,
    savings: configuredSavingsCategories,
    loans: [...configuredLoanCategories, "Loan Repayment"],
    other: OTHER_CATEGORIES,
  };

  useEffect(() => {
    let cancelled = false;
    getFinancialSummary(role, societyId).then((response) => {
      if (cancelled || !response.success || !response.data?.loanBalanceCategories?.length) return;
      const configured = response.data.loanBalanceCategories.filter((value): value is FinancialCategory =>
        DEFAULT_LOAN_CATEGORIES.includes(value as FinancialCategory) || ["Okada Loan", "Education Loan", "Furniture Loan"].includes(value)
      );
      if (configured.length) setConfiguredLoanCategories(configured);
    }).catch(() => { /* Keep safe defaults if the summary is unavailable. */ });
    return () => { cancelled = true; };
  }, [role, societyId]);

  useEffect(() => {
    let cancelled = false;
    getLoanBalanceSettings(societyId).then((response) => {
      if (cancelled || !response.success || !response.data?.savingsCategories?.length) return;
      const available = response.data.savingsCategories.filter((value): value is FinancialCategory => SAVINGS_CATEGORIES.includes(value as FinancialCategory));
      if (available.length) setConfiguredSavingsCategories(available);
    }).catch(() => { /* Keep defaults if category settings are unavailable. */ });
    return () => { cancelled = true; };
  }, [societyId]);

  useEffect(() => {
    setLoanId("");
    setMemberLoans([]);
    if (!memberId || category !== "Loan Repayment") return;
    let cancelled = false;
    setLoadingLoans(true);
    listLoans(role, societyId, { pageNumber: 1, pageSize: 100, memberId, status: "Disbursed" })
      .then((response) => {
        if (!cancelled && response.success && response.data) setMemberLoans(response.data.items.filter((loan) => loan.outstandingBalance > 0));
      })
      .catch(() => { if (!cancelled) setMemberLoans([]); })
      .finally(() => { if (!cancelled) setLoadingLoans(false); });
    return () => { cancelled = true; };
  }, [category, memberId, role, societyId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!memberId) {
      setError("Select a member.");
      return;
    }
    const parsedAmount = Number(amount);
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a positive amount.");
      return;
    }
    if (!transactionDate) {
      setError("Select a transaction date.");
      return;
    }
    if (category === "Loan Repayment" && !loanId) {
      setError("Select the specific loan this repayment belongs to.");
      return;
    }
    if (!await confirmAction("Record this transaction?", `Record ${category} for ₦${parsedAmount.toLocaleString()} on ${transactionDate}?`, "Record transaction")) return;
    setSubmitting(true);
    try {
      const response = await create(memberId, category, parsedAmount, transactionDate, referenceNumber, paymentMethod, loanId || null);
      if (!response.success || !response.data) {
        setError(response.message || "The transaction could not be recorded.");
        return;
      }
      setCreated(response.data);
      await showSuccess("Transaction recorded", `${category} · ₦${parsedAmount.toLocaleString()} · ${transactionDate}`);
      setMemberId("");
      setAmount("");
      setTransactionDate("");
      setReferenceNumber("");
      setPaymentMethod("");
      setLoanId("");
    } catch (err) {
      const message = err instanceof ApiError ? err.message || "The transaction could not be recorded." : "Could not reach the server.";
      setError(message); await showError("Transaction not recorded", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="w-full min-w-0 max-w-2xl rounded-2xl border border-brand-line bg-surface-card p-4 sm:p-6">
      <h2 className="font-heading text-lg font-bold text-heading">Record a transaction</h2>

      {created && (
        <RecordedTransactionCard key={created.id} transaction={created} onUpdate={update} />
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-3">
        <SocietyMemberPicker role={role} societyId={societyId} value={memberId} onChange={setMemberId} disabled={submitting} />

        <div>
          <label htmlFor="transaction-group" className="mb-1 block text-sm font-semibold text-heading">Record type</label>
          <select id="transaction-group" value={recordGroup} onChange={(e) => { const next = e.target.value as RecordGroup; setRecordGroup(next); setCategory(groupCategories[next][0]); }} className="mb-3 w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30">
            <option value="shares">Shares</option><option value="savings">Savings</option><option value="loans">Loans</option><option value="other">Other</option>
          </select>
          <label htmlFor="transaction-category" className="mb-1 block text-sm font-semibold text-heading">{recordGroup === "shares" ? "Share category" : recordGroup === "savings" ? "Savings category" : recordGroup === "loans" ? "Loan category" : "Other category"}</label>
          <select
            id="transaction-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as FinancialCategory)}
            className="w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30"
          >
            {groupCategories[recordGroup].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        {category === "Loan Repayment" && (
          <div>
            <label htmlFor="transaction-loan" className="mb-1 block text-sm font-semibold text-heading">Target loan</label>
            <select id="transaction-loan" value={loanId} onChange={(e) => setLoanId(e.target.value)} disabled={!memberId || loadingLoans || submitting} className="w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30">
              <option value="">{!memberId ? "Select a member first" : loadingLoans ? "Loading member loans…" : memberLoans.length ? "Select a loan" : "No outstanding loans found"}</option>
              {memberLoans.map((loan) => <option key={loan.id} value={loan.id}>{loan.loanType ? loan.loanType.replace(/Loan$/, " Loan") : "Loan"} · Outstanding ₦{loan.outstandingBalance.toLocaleString()} · {loan.approvalDate}</option>)}
            </select>
            <p className="mt-1 text-xs text-brand-ink/60">This repayment will be posted to the selected loan and its outstanding balance.</p>
          </div>
        )}

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <Input
              id="transaction-amount"
              label="Amount (₦ Naira)"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
            <AmountInWords raw={amount} />
          </div>
          <div className="min-w-0">
            <Input
              id="transaction-date"
              label="Transaction date"
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <Input id="transaction-reference" label="Reference number (optional)" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value.toUpperCase())} maxLength={100} />
          </div>
          <div className="min-w-0">
            <label htmlFor="transaction-payment-method" className="mb-1 block text-sm font-semibold text-heading">Payment method (optional)</label>
            <select id="transaction-payment-method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "")} className="w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30">
              <option value="">Not specified</option><option value="Cash">Cash</option><option value="Transfer">Transfer</option>
            </select>
          </div>
        </div>

        <Button type="submit" disabled={submitting} className="self-start">
          {submitting ? "Recording…" : "Record transaction"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </section>
  );
}

/**
 * Shown right after a create succeeds — the only way to reach a
 * transaction's id, since there's still no list/read endpoint to look
 * one up later. Lets the person fix a typo (wrong category, amount or
 * date) in the transaction they just entered via PUT .../{transactionId},
 * without re-navigating anywhere. `memberId` can't be changed here —
 * UpdateFinancialTransactionService doesn't accept one — so a
 * wrong-member mistake still has no fix on this backend.
 */
function RecordedTransactionCard({
  transaction,
  onUpdate,
}: {
  transaction: CreatedFinancialTransactionData | UpdatedFinancialTransactionData;
  onUpdate: (
    transactionId: string,
    category: FinancialCategory,
    amount: number,
    transactionDate: string,
    version: number,
    referenceNumber: string,
    paymentMethod: PaymentMethod | "",
    correctionReason?: string
  ) => Promise<ApiEnvelope<UpdatedFinancialTransactionData>>;
}) {
  const [current, setCurrent] = useState(transaction);
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<FinancialCategory>(
    (FINANCIAL_CATEGORIES as readonly string[]).includes(transaction.category)
      ? (transaction.category as FinancialCategory)
      : FINANCIAL_CATEGORIES[0]
  );
  const [amount, setAmount] = useState(String(transaction.amount));
  const [transactionDate, setTransactionDate] = useState(transaction.transactionDate);
  const [referenceNumber, setReferenceNumber] = useState(transaction.referenceNumber ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">(transaction.paymentMethod ?? "");
  const [correctionReason, setCorrectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsedAmount = Number(amount);
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a positive amount.");
      return;
    }
    if (!transactionDate) {
      setError("Select a transaction date.");
      return;
    }
    if (!await confirmAction("Update this transaction?", "The existing transaction values will be replaced.", "Save changes")) return;
    setSubmitting(true);
    try {
      const response = await onUpdate(current.id, category, parsedAmount, transactionDate, current.version, referenceNumber, paymentMethod, correctionReason);
      if (!response.success || !response.data) {
        setError(response.message || "The transaction could not be updated.");
        return;
      }
      setCurrent(response.data);
      setNotice(response.message || "Updated.");
      setEditing(false);
      await showSuccess("Transaction updated", response.message || "The transaction changes were saved.");
    } catch (err) {
      const conflict = err instanceof ApiError && (err.body as { code?: string } | null)?.code === "FINANCIAL_TRANSACTION_CONFLICT";
      const message = conflict ? "This entry changed. Reload its current version from Financial Transactions before editing again." : err instanceof ApiError ? err.message || "The transaction could not be updated." : "Could not reach the server.";
      setError(message); await showError("Transaction not updated", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-brand-ink">
          Recorded: {current.category} — <Money value={current.amount} /> on{" "}
          {current.transactionDate}.
          {current.referenceNumber && <> Reference {current.referenceNumber}.</>}
          {current.paymentMethod && <> Paid by {current.paymentMethod}.</>}
        </p>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 text-sm font-medium text-brand-gold-dark hover:underline"
          >
            Edit
          </button>
        )}
      </div>

      {editing && (
        <form onSubmit={handleSubmit} noValidate className="mt-3 flex flex-col gap-3">
          <div>
            <label
              htmlFor={`edit-category-${current.id}`}
              className="mb-1 block text-sm font-semibold text-heading"
            >
              Category
            </label>
            <select
              id={`edit-category-${current.id}`}
              value={category}
              onChange={(e) => setCategory(e.target.value as FinancialCategory)}
              className="w-full rounded-full border border-brand-line bg-brand-cream px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/30"
            >
              {FINANCIAL_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                id={`edit-amount-${current.id}`}
                label="Amount (₦ Naira)"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <AmountInWords raw={amount} />
            </div>
            <div className="flex-1">
              <Input
                id={`edit-date-${current.id}`}
                label="Transaction date"
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input id={`edit-reference-${current.id}`} label="Reference number (optional)" value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value.toUpperCase())} maxLength={100} />
            </div>
            <div className="flex-1">
              <label htmlFor={`edit-payment-method-${current.id}`} className="mb-1 block text-sm font-semibold text-heading">Payment method (optional)</label>
              <select id={`edit-payment-method-${current.id}`} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "")} className="w-full rounded-full border border-brand-line bg-brand-cream px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/30">
                <option value="">Not specified</option><option value="Cash">Cash</option><option value="Transfer">Transfer</option>
              </select>
            </div>
          </div>
          <Input id={`edit-reason-${current.id}`} label="Correction reason (optional)" value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} maxLength={500} />
          <div className="flex gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Save correction"}
            </Button>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {notice && <p className="mt-2 text-sm text-brand-green">{notice}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </div>
  );
}
