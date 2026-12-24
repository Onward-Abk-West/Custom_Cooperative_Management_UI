"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Pagination } from "@/components/ui/Pagination";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { Money } from "@/components/money/MoneyPopup";
import { listSocietyMembers, type SocietyMemberSummary } from "@/lib/api/society-members";
import { canManageLoans, createLoan, disburseLoan, getLoanDocument, listLoans, listLoanMembers, recordLoanRepayment, uploadLoanForm, type LoanItem, type LoanStatus, type LoanType, type LoanMember } from "@/lib/api/loans";
import { readSessionInfo } from "@/lib/session";
import { useSociety } from "@/lib/society-context";
import { usePageSize } from "@/lib/use-page-size";
import { isSuperadmin, type Role } from "@/lib/roles";
import { confirmAction, showError, showSuccess } from "@/lib/feedback";
import { useSocietyPermissions } from "@/lib/use-society-permissions";

const PAGE_SIZE = 25;
const STATUSES: Array<LoanStatus | ""> = ["", "Pending", "Approved", "Disbursed", "Paid"];
const LOAN_TYPES: Record<LoanType, string> = {
  CarLoan: "Car Loan",
  BuildingLoan: "Building Loan",
  NormalLoan: "Normal Loan",
  OkadaLoan: "Okada Loan",
  EducationLoan: "Education Loan",
  FurnitureLoan: "Furniture Loan",
};

function today() { return new Date().toISOString().slice(0, 10); }
function newIdempotencyKey() { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`; }

export default function LoansPage() {
  const { societyId: selectedSociety } = useSociety();
  const [role, setRole] = useState<Role | null>(null);
  const [ownSocietyId, setOwnSocietyId] = useState("");
  const [rows, setRows] = useState<LoanItem[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = usePageSize(PAGE_SIZE);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [filters, setFilters] = useState({ status: "" as LoanStatus | "", startDate: "", endDate: "", memberId: "" });
  const [draft, setDraft] = useState(filters);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberOptions, setMemberOptions] = useState<SocietyMemberSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<LoanItem | null>(null);
  const [repayLoan, setRepayLoan] = useState<LoanItem | null>(null);
  const [disbursingId, setDisbursingId] = useState<string | null>(null);
  const [disburseTarget, setDisburseTarget] = useState<LoanItem | null>(null);
  const [approvedAmount, setApprovedAmount] = useState("");
  const [approvedOn, setApprovedOn] = useState(today());
  const societyId = role === "developer_superadmin" || role === "onward_superadmin" ? selectedSociety : ownSocietyId;
  const permissions = useSocietyPermissions(societyId, Boolean(role && societyId));

  useEffect(() => {
    const session = readSessionInfo();
    setRole(session?.role ?? null);
    setOwnSocietyId(session?.societyId ?? "");
  }, []);

  useEffect(() => {
    if (!role || !societyId) { setRows([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError(null);
    listLoans(role, societyId, { pageNumber, pageSize, ...filters })
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) throw new Error(response.message || "Loan records could not be loaded.");
        setRows(response.data.items);
        setTotalCount(response.data.totalCount);
        setTotalPages(response.data.totalPages);
      })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : "Loan records could not be loaded."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, societyId, pageNumber, pageSize, filters, reload]);

  useEffect(() => {
    if (!societyId || role === "member") { setMemberOptions([]); return; }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      listSocietyMembers(societyId, 1, 25, memberSearch)
        .then((response) => { if (!cancelled && response.success && response.data) setMemberOptions(response.data.items.filter((m) => m.roles.includes("Member") && m.status === "Active")); })
        .catch(() => { if (!cancelled) setMemberOptions([]); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [role, societyId, memberSearch]);

  const canCreateLoan = role ? (isSuperadmin(role) || permissions.hasPermission("loans.create")) : false;
  const canDisburseLoan = role ? (isSuperadmin(role) || permissions.hasPermission("loans.disburse")) : false;
  const canRepayLoan = role ? (isSuperadmin(role) || permissions.hasPermission("loans.repay")) : false;
  const canView = role === "member" || isSuperadmin(role ?? "member") || permissions.hasPermission("loans.view");
  const isMember = role === "member";
  const refresh = useCallback(() => setReload((v) => v + 1), []);

  if (!role) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  if (!canView) return <p className="text-sm text-brand-ink/60">Loan records are not available for your role.</p>;
  if (!societyId) return <p className="rounded-2xl border border-dashed border-brand-line p-6 text-sm text-brand-ink/60">Choose a society from the sidebar to view its loan records.</p>;

  function applyFilters(event: FormEvent) { event.preventDefault(); setFilters({ ...draft }); setPageNumber(1); }

  return <main className="flex min-w-0 flex-col gap-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="font-heading text-2xl font-bold text-heading">{isMember ? "My Loans" : "Loans"}</h1><p className="mt-1 max-w-2xl text-sm text-brand-ink/60">{isMember ? "View your loan balances, repayments, and status." : "Track approved loans, disbursements, repayments, outstanding balances, and signed forms."}</p></div>
      {canCreateLoan && <button type="button" onClick={() => setCreateOpen(true)} className="rounded-full bg-brand-green px-5 py-2.5 text-sm font-semibold text-brand-cream transition hover:brightness-110">+ Loan Entry</button>}
    </header>

    <form onSubmit={applyFilters} className="grid grid-cols-1 gap-3 rounded-2xl bg-surface-card p-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="text-xs font-semibold text-heading">Status<select value={draft.status} onChange={(e) => setDraft((v) => ({ ...v, status: e.target.value as LoanStatus | "" }))} className="mt-1 w-full rounded-xl border border-brand-line bg-surface-card px-3 py-2 text-sm font-normal text-brand-ink">{STATUSES.map((status) => <option key={status || "all"} value={status}>{status || "All statuses"}</option>)}</select></label>
      {!isMember && <label className="text-xs font-semibold text-heading">Search members<input value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} placeholder="Name, phone, number" className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2 text-sm font-normal text-brand-ink" /><select aria-label="Filter by member" value={draft.memberId} onChange={(e) => setDraft((v) => ({ ...v, memberId: e.target.value }))} className="mt-1 w-full rounded-xl border border-brand-line bg-surface-card px-3 py-2 text-sm font-normal text-brand-ink"><option value="">All members</option>{memberOptions.map((m) => <option key={m.userId} value={m.userId}>{m.name || m.phoneNumber || m.email || "Member"}</option>)}</select></label>}
      <label className="text-xs font-semibold text-heading">Approved from<input type="date" value={draft.startDate} onChange={(e) => setDraft((v) => ({ ...v, startDate: e.target.value }))} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2 text-sm font-normal text-brand-ink" /></label>
      <label className="text-xs font-semibold text-heading">Approved to<input type="date" value={draft.endDate} onChange={(e) => setDraft((v) => ({ ...v, endDate: e.target.value }))} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2 text-sm font-normal text-brand-ink" /></label>
      <div className="flex items-end gap-2"><button disabled={loading} className="rounded-full bg-brand-green px-4 py-2 text-sm font-semibold text-brand-cream disabled:opacity-50">Apply filters</button><button type="button" onClick={() => { setDraft({ status: "", startDate: "", endDate: "", memberId: "" }); setFilters({ status: "", startDate: "", endDate: "", memberId: "" }); setPageNumber(1); }} className="rounded-full border border-brand-line px-4 py-2 text-sm">Clear</button></div>
    </form>

    {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
    {loading ? <div className="animate-pulse rounded-2xl bg-surface-card p-7 text-sm text-brand-ink/60">Loading loans…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-brand-line p-8 text-center text-sm text-brand-ink/60">No loans match these filters.</div> :
      <div className="overflow-x-auto rounded-2xl bg-surface-card p-2"><Table className="min-w-[900px]"><TableHead className="border-b border-brand-line/70 bg-transparent"><TableRow>{!isMember && <TableHeaderCell>Member</TableHeaderCell>}<TableHeaderCell>Request date</TableHeaderCell><TableHeaderCell>Loan type</TableHeaderCell><TableHeaderCell>Requested</TableHeaderCell><TableHeaderCell>Tenor</TableHeaderCell><TableHeaderCell>Approved amount</TableHeaderCell><TableHeaderCell>Repaid</TableHeaderCell><TableHeaderCell>Outstanding</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell><TableHeaderCell>{isMember ? "Details" : "Actions"}</TableHeaderCell></TableRow></TableHead><TableBody>{rows.map((loan) => <TableRow key={loan.id}>{!isMember && <TableCell><span className="font-medium">{loan.memberName}</span>{loan.membershipNumber && <span className="block text-xs text-brand-ink/50"><MembershipNumber value={loan.membershipNumber} /></span>}</TableCell>}<TableCell className="whitespace-nowrap">{loan.approvalDate}</TableCell><TableCell>{loan.loanType ? LOAN_TYPES[loan.loanType] : "—"}</TableCell><TableCell><Money value={loan.requestedAmount ?? loan.principalAmount} /></TableCell><TableCell>{loan.tenorMonths ? `${loan.tenorMonths} months` : "—"}</TableCell><TableCell>{loan.status === "Pending" ? "Pending" : <Money value={loan.principalAmount} />}</TableCell><TableCell><Money value={loan.totalRepaid} /></TableCell><TableCell className="font-semibold"><Money value={loan.outstandingBalance} /></TableCell><TableCell><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${loan.status === "Paid" ? "bg-status-good/15 text-status-good" : loan.status === "Disbursed" ? "bg-brand-green/15 text-brand-green-deep" : "bg-brand-gold/20 text-brand-gold-dark"}`}>{loan.status}</span></TableCell><TableCell><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setSelected(loan)} className="font-semibold text-brand-green-deep hover:underline">Details</button>{canDisburseLoan && (loan.status === "Pending" || loan.status === "Approved") && <button type="button" disabled={disbursingId === loan.id} onClick={() => void handleDisburse(loan)} className="font-semibold text-brand-green-deep hover:underline disabled:opacity-50">{disbursingId === loan.id ? "Disbursing…" : "Disburse"}</button>}{canRepayLoan && loan.status === "Disbursed" && loan.outstandingBalance > 0 && <button type="button" onClick={() => setRepayLoan(loan)} className="font-semibold text-brand-green-deep hover:underline">Record repayment</button>}</div></TableCell></TableRow>)}</TableBody></Table></div>}
    {!loading && <Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />}

    {createOpen && canCreateLoan && <LoanEntryModal role={role} societyId={societyId} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); refresh(); }} />}
    {disburseTarget && <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" role="presentation" onClick={() => setDisburseTarget(null)}>
      <section role="dialog" aria-modal="true" aria-labelledby="disburse-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-surface-card p-6 shadow-2xl">
        <h2 id="disburse-title" className="font-heading text-xl font-bold">Approve and disburse loan</h2>
        <p className="mt-2 text-sm text-brand-ink/70">{disburseTarget.memberName} · {disburseTarget.loanType ? LOAN_TYPES[disburseTarget.loanType] : "Type unavailable"}</p>
        <p className="mt-2 text-sm">Requested: <Money value={disburseTarget.requestedAmount ?? disburseTarget.principalAmount} label="Requested loan" /></p>
        <form className="mt-4 grid gap-4" onSubmit={async (e) => {
          e.preventDefault();
          const value = Number(approvedAmount);
          if (!value || value <= 0 || value > (disburseTarget.requestedAmount ?? disburseTarget.principalAmount)) {
            await showError("Invalid amount", "Enter a positive amount no greater than the requested amount."); return;
          }
          if (!await confirmAction("Confirm disbursement?", `Disburse ₦${value.toLocaleString()} to ${disburseTarget.memberName}?`, "Disburse")) return;
          setDisbursingId(disburseTarget.id);
          try {
            const response = await disburseLoan(role, societyId, disburseTarget.id, value, approvedOn);
            if (!response.success) throw new Error(response.message || "Disbursement failed.");
            setDisburseTarget(null); refresh();
            await showSuccess("Loan disbursed", "The approved amount is now recorded as the member's loan.");
          } catch (err) { await showError("Loan not disbursed", err instanceof Error ? err.message : "Please try again."); }
          finally { setDisbursingId(null); }
        }}>
          <label className="text-sm font-semibold">Approved amount<input required type="number" min="0.01" step="0.01" max={disburseTarget.requestedAmount ?? disburseTarget.principalAmount} value={approvedAmount} onChange={(e) => setApprovedAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2" /></label>
          <label className="text-sm font-semibold">Approval date<input required type="date" min={disburseTarget.approvalDate} max={today()} value={approvedOn} onChange={(e) => setApprovedOn(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2" /></label>
          <div className="flex justify-end gap-2"><button type="button" disabled={!!disbursingId} onClick={() => setDisburseTarget(null)} className="rounded-full border border-brand-line px-4 py-2">Cancel</button><button disabled={!!disbursingId} className="rounded-full bg-brand-green px-4 py-2 font-semibold text-brand-cream disabled:opacity-60">{disbursingId ? "Processing…" : "Approve and disburse"}</button></div>
        </form>
      </section>
    </div>}
    {repayLoan && <RepaymentModal loan={repayLoan} role={role} societyId={societyId} onClose={() => setRepayLoan(null)} onSaved={() => { setRepayLoan(null); refresh(); }} />}
    {selected && <LoanDetails loan={selected} role={role} societyId={societyId} onClose={() => setSelected(null)} />}
  </main>;

  async function handleDisburse(loan: LoanItem) {
    setApprovedAmount(""); setApprovedOn(today()); setDisburseTarget(loan);
  }
}

function LoanEntryModal({ role, societyId, onClose, onCreated }: { role: Role; societyId: string; onClose: () => void; onCreated: () => void }) {
  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<LoanMember[]>([]);
  const [selectedMember, setSelectedMember] = useState<LoanMember | null>(null);
  const [memberPage, setMemberPage] = useState(1);
  const [memberPages, setMemberPages] = useState(0);
  const [memberCount, setMemberCount] = useState(0);
  const [memberId, setMemberId] = useState("");
  const [memberLoading, setMemberLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [loanType, setLoanType] = useState<LoanType>("NormalLoan");
  const [approvalDate, setApprovalDate] = useState(today());
  const [tenor, setTenor] = useState("");
  const [remarks, setRemarks] = useState("");
  const [loanForm, setLoanForm] = useState<File | null>(null);
  const [signature, setSignature] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestKey = useRef<string | null>(null);
  const uploadedFormId = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMemberLoading(true);
    const timer = window.setTimeout(() => {
      listLoanMembers(role, societyId, memberSearch, memberPage)
        .then((response) => {
          if (cancelled) return;
          if (!response.success || !response.data) throw new Error(response.message || "Member search could not be loaded.");
          setMembers(response.data.items); setMemberPages(response.data.totalPages); setMemberCount(response.data.totalCount);
        })
        .catch(() => { if (!cancelled) setError("Member search could not be loaded."); })
        .finally(() => { if (!cancelled) setMemberLoading(false); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [role, societyId, memberSearch, memberPage]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!memberId || !amount || Number(amount) <= 0 || !approvalDate || !loanForm) {
      setError("Choose an active member, enter a valid amount and approval date, and attach the signed loan form."); return;
    }
    if (!await confirmAction("Submit this loan request?", `Request ₦${Number(amount).toLocaleString()} for ${selectedMember?.name ?? "the selected member"}?`, "Submit request")) return;
    setSubmitting(true);
    try {
      if (!requestKey.current) requestKey.current = newIdempotencyKey();
      if (!uploadedFormId.current) {
        const uploaded = await uploadLoanForm(role, societyId, memberId, loanForm, signature);
        uploadedFormId.current = uploaded.id;
      }
      const response = await createLoan(role, societyId, {
        memberId, amount: Number(amount), loanType, approvalDate, tenorMonths: tenor ? Number(tenor) : null,
        loanFormId: uploadedFormId.current, remarks, idempotencyKey: requestKey.current,
      });
      if (!response.success || !response.data) throw new Error(response.message || "The loan could not be recorded.");
      await showSuccess("Loan request submitted", `${selectedMember?.name ?? "Member"} · ₦${Number(amount).toLocaleString()} is pending approval and disbursement.`);
      onCreated();
    } catch (err) {
      const message = err instanceof Error ? err.message : "The loan could not be recorded.";
      setError(message); await showError("Loan not recorded", message);
    } finally { setSubmitting(false); }
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3 sm:p-5" role="presentation" onClick={onClose}><section role="dialog" aria-modal="true" aria-labelledby="loan-entry-heading" onClick={(event) => event.stopPropagation()} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-surface-card p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-3"><div><h2 id="loan-entry-heading" className="font-heading text-xl font-bold text-heading">Loan Entry</h2><p className="mt-1 text-sm text-brand-ink/60">Submit the signed form to create a pending request. Enter the approved amount when disbursing.</p></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-2 text-2xl leading-none">×</button></div>
    <form onSubmit={submit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="loan-member-search" className="text-sm font-semibold">Member</label>
        <details className="mt-1 rounded-xl border border-brand-line bg-surface-card">
          <summary className="cursor-pointer px-3 py-2.5 text-sm">{selectedMember ? `${selectedMember.name || selectedMember.email || "Member"} · ${selectedMember.membershipNumber || "No number"}` : "Search and select an active member"}</summary>
          <div className="border-t border-brand-line p-3">
            <input id="loan-member-search" type="search" maxLength={100} value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberPage(1); }} placeholder="Search name, email or member number" className="w-full rounded-xl border border-brand-line bg-transparent px-3 py-2 text-sm" />
            <div className="mt-2 max-h-48 overflow-y-auto" aria-live="polite">
              {memberLoading ? <p className="p-2 text-sm">Searching…</p> : members.length === 0 ? <p className="p-2 text-sm">No matching active members.</p> : members.map((member) =>
                <button key={member.userId} type="button" onClick={(e) => {
                  setMemberId(member.userId); setSelectedMember(member); e.currentTarget.closest("details")?.removeAttribute("open");
                }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-line/25 focus:bg-brand-line/25">
                  {member.name || member.email || "Member"} <span className="text-brand-ink/60">· {member.membershipNumber || "No number"}</span>
                </button>)}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>{memberCount} matches · Page {memberPage} of {Math.max(1, memberPages)}</span>
              <div className="flex gap-2"><button type="button" disabled={memberPage <= 1 || memberLoading} onClick={() => setMemberPage((p) => p - 1)} className="rounded border border-brand-line px-2 py-1 disabled:opacity-40">Previous</button><button type="button" disabled={memberPage >= memberPages || memberLoading} onClick={() => setMemberPage((p) => p + 1)} className="rounded border border-brand-line px-2 py-1 disabled:opacity-40">Next</button></div>
            </div>
          </div>
        </details>
      </div>
      <label className="text-sm font-semibold">Loan type<select value={loanType} onChange={(e) => setLoanType(e.target.value as LoanType)} className="mt-1 w-full rounded-xl border border-brand-line bg-surface-card px-3 py-2.5 text-sm font-normal">{Object.entries(LOAN_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="text-sm font-semibold">Requested amount<input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label>
      <label className="text-sm font-semibold">Request date<input required type="date" max={today()} value={approvalDate} onChange={(e) => setApprovalDate(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label>
      <label className="text-sm font-semibold">Tenor (months, optional)<input type="number" min="1" max="600" value={tenor} onChange={(e) => setTenor(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label>
      <div className="rounded-2xl border border-brand-line bg-brand-line/10 p-4">
        <p className="text-sm font-semibold text-heading">Signed loan form <span className="text-status-bad">*</span></p>
        <p className="mt-1 text-xs text-brand-ink/60">Upload a signed form as PDF, JPG, or PNG.</p>
        <label htmlFor="loan-signed-form" className="mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-green/50 bg-surface-card px-3 py-4 text-center transition hover:border-brand-green hover:bg-brand-green/5 focus-within:ring-2 focus-within:ring-brand-gold/50">
          <input id="loan-signed-form" required type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => { setLoanForm(e.target.files?.[0] ?? null); uploadedFormId.current = null; }} className="sr-only" />
          <span className="text-sm font-semibold text-brand-green-deep">{loanForm ? "Change signed form" : "Choose signed loan form"}</span>
          <span className="max-w-full break-all text-xs text-brand-ink/60">{loanForm?.name ?? "PDF, JPG, or PNG"}</span>
        </label>
      </div>
      <div className="rounded-2xl border border-brand-line bg-brand-line/10 p-4">
        <p className="text-sm font-semibold text-heading">Separate signature image <span className="font-normal text-brand-ink/50">(optional)</span></p>
        <p className="mt-1 text-xs text-brand-ink/60">Add a signature image if it is separate from the signed form.</p>
        <label htmlFor="loan-signature-image" className="mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-line bg-surface-card px-3 py-4 text-center transition hover:border-brand-green/70 hover:bg-brand-green/5 focus-within:ring-2 focus-within:ring-brand-gold/50">
          <input id="loan-signature-image" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" onChange={(e) => { setSignature(e.target.files?.[0] ?? null); uploadedFormId.current = null; }} className="sr-only" />
          <span className="text-sm font-semibold text-brand-green-deep">{signature ? "Change signature image" : "Choose signature image"}</span>
          <span className="max-w-full break-all text-xs text-brand-ink/60">{signature?.name ?? "JPG or PNG"}</span>
        </label>
      </div>
      <label className="text-sm font-semibold sm:col-span-2">Remarks<textarea maxLength={1000} rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label>
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad sm:col-span-2">{error}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={onClose} disabled={submitting} className="rounded-full border border-brand-line px-4 py-2.5 text-sm">Cancel</button><button type="submit" disabled={submitting} className="rounded-full bg-brand-green px-5 py-2.5 text-sm font-semibold text-brand-cream disabled:opacity-60">{submitting ? "Submitting…" : "Submit"}</button></div>
    </form>
  </section></div>;
}

function RepaymentModal({ loan, role, societyId, onClose, onSaved }: { loan: LoanItem; role: Role; societyId: string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState<"" | "Cash" | "Transfer">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(newIdempotencyKey());
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(null);
    const value = Number(amount);
    if (!value || value <= 0 || value > loan.outstandingBalance) { setError(`Enter an amount up to ₦${loan.outstandingBalance.toLocaleString()}.`); return; }
    if (!await confirmAction("Record this repayment?", `${loan.memberName} · ₦${value.toLocaleString()}`, "Record repayment")) return;
    setSaving(true);
    try {
      const response = await recordLoanRepayment(role, societyId, loan.id, {
        amount: value, repaymentDate: date, idempotencyKey: key.current,
        referenceNumber: reference || null, paymentMethod: method || null,
      });
      if (!response.success) throw new Error(response.message || "The repayment could not be recorded.");
      await showSuccess("Repayment recorded", `New balance: ₦${response.data?.outstandingBalance.toLocaleString() ?? "0"}`);
      onSaved();
    } catch (err) { const message = err instanceof Error ? err.message : "The repayment could not be recorded."; setError(message); await showError("Repayment not recorded", message); }
    finally { setSaving(false); }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3" role="presentation" onClick={onClose}><section role="dialog" aria-modal="true" aria-labelledby="repayment-heading" onClick={(event) => event.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-surface-card p-6 shadow-2xl"><div className="flex justify-between gap-3"><div><h2 id="repayment-heading" className="font-heading text-xl font-bold">Record loan repayment</h2><p className="mt-1 text-sm text-brand-ink/60">Outstanding: <Money value={loan.outstandingBalance} label="Outstanding balance" /></p></div><button type="button" aria-label="Close" onClick={onClose} className="text-2xl">×</button></div><form onSubmit={submit} className="mt-4 grid gap-3"><label className="text-sm font-semibold">Amount<input required type="number" min="0.01" max={loan.outstandingBalance} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label><label className="text-sm font-semibold">Date<input required type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label><label className="text-sm font-semibold">Payment method<select value={method} onChange={(e) => setMethod(e.target.value as typeof method)} className="mt-1 w-full rounded-xl border border-brand-line bg-surface-card px-3 py-2.5 text-sm font-normal"><option value="">Select method</option><option value="Cash">Cash</option><option value="Transfer">Transfer</option></select></label><label className="text-sm font-semibold">Reference (optional)<input maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-xl border border-brand-line bg-transparent px-3 py-2.5 text-sm font-normal" /></label>{error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}<div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={onClose} className="rounded-full border border-brand-line px-4 py-2">Cancel</button><button disabled={saving} className="rounded-full bg-brand-green px-4 py-2 font-semibold text-brand-cream disabled:opacity-60">{saving ? "Recording…" : "Record repayment"}</button></div></form></section></div>;
}

function LoanDetails({ loan, role, societyId, onClose }: { loan: LoanItem; role: Role; societyId: string; onClose: () => void }) {
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState<string | null>(null);
  async function openDocument() {
    setDocumentLoading(true); setDocumentError(null);
    try {
      const response = await getLoanDocument(role, societyId, loan.id);
      if (!response.success || !response.data?.url) throw new Error(response.message || "The signed loan form is not available.");
      window.location.assign(response.data.url);
    } catch (err) { setDocumentError(err instanceof Error ? err.message : "The signed loan form is unavailable."); }
    finally { setDocumentLoading(false); }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3" role="presentation" onClick={onClose}><section role="dialog" aria-modal="true" aria-labelledby="loan-details-heading" onClick={(event) => event.stopPropagation()} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-surface-card p-6 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 id="loan-details-heading" className="font-heading text-xl font-bold">Loan details</h2><p className="mt-1 text-sm text-brand-ink/60">{loan.memberName} · {loan.status}</p></div><button type="button" aria-label="Close" onClick={onClose} className="text-2xl">×</button></div><dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">{[["Loan type", loan.loanType ? LOAN_TYPES[loan.loanType] : "Not recorded"], ["Requested", loan.requestedAmount != null ? <Money value={loan.requestedAmount} label="Requested loan" /> : "Not recorded"], ["Approved amount", loan.status === "Pending" ? "Pending" : <Money value={loan.principalAmount} label="Approved amount" />], ["Total repaid", <Money value={loan.totalRepaid} label="Total repaid" />], ["Outstanding", <Money value={loan.outstandingBalance} label="Outstanding balance" />], ["Request date", loan.approvalDate], ["Approval date", loan.approvedOn || "Pending / not recorded"], ["Tenor", loan.tenorMonths ? `${loan.tenorMonths} months` : "Not specified"], ["Disbursed", loan.disbursedAtUtc ? new Date(loan.disbursedAtUtc).toLocaleString() : "No"], ["Remarks", loan.remarks || "—"]].map(([label, value]) => <div key={String(label)} className="rounded-xl bg-brand-line/10 p-3"><dt className="text-xs text-brand-ink/55">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value}</dd></div>)}</dl>{role !== "member" && <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={documentLoading} onClick={() => void openDocument()} className="rounded-full bg-brand-green px-4 py-2 text-sm font-semibold text-brand-cream disabled:opacity-60">{documentLoading ? "Preparing document…" : "View / download signed form"}</button>{documentError && <p role="alert" className="text-sm text-status-bad">{documentError}</p>}</div>}</section></div>;
}


