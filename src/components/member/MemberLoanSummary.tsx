"use client";

import { useEffect, useState } from "react";
import { listLoans, type LoanItem, type LoanType } from "@/lib/api/loans";
import type { Role } from "@/lib/roles";
import { Money } from "@/components/money/MoneyPopup";
import { Pagination } from "@/components/ui/Pagination";

const TYPES: Record<LoanType, string> = {
  CarLoan: "Car Loan",
  BuildingLoan: "Building Loan",
  NormalLoan: "Normal Loan",
  OkadaLoan: "Okada Loan",
  EducationLoan: "Education Loan",
  FurnitureLoan: "Furniture Loan",
};

export function MemberLoanSummary({ role, societyId, memberId }: { role: Role; societyId: string; memberId?: string }) {
  const [items, setItems] = useState<LoanItem[]>([]);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!societyId || (role !== "member" && !memberId)) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError("");
    listLoans(role, societyId, { pageNumber: page, pageSize: size, memberId })
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) throw new Error(response.message || "Loans could not be loaded.");
        // Members only see disbursed or paid loans on the member endpoint.
        const visible = response.data.items;
        setItems(visible); setTotal(response.data.totalCount); setPages(response.data.totalPages);
      })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : "Loans could not be loaded."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, societyId, memberId, page, size, retry]);

  return <section className="rounded-3xl bg-surface-card p-5" aria-label="Member loans">
    <h2 className="font-heading text-lg font-bold text-heading">{role === "member" ? "My loans" : "Member loans"}</h2>
    {loading ? <p role="status" className="mt-3 text-sm">Loading loans…</p> : error ? <div role="alert" className="mt-3 text-sm text-status-bad">{error} <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>Retry</button></div> : <>
      {items.length === 0 && <p className="mt-3 text-sm text-brand-ink/60">No disbursed loans found.</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{items.map((loan) => <details key={loan.id} className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#7a1c1c] to-[#c62828] p-4 text-white">
        <summary className="cursor-pointer list-none">
          <span className="flex justify-between gap-2 text-sm font-semibold"><span>{loan.loanType ? TYPES[loan.loanType] : "Loan"}</span><span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{loan.status}</span></span>
          <span className="mt-2 block text-xs text-white/80">{loan.status === "Pending" ? "Requested amount" : "Outstanding balance"}</span>
          <span className="block break-words text-2xl font-bold"><Money value={loan.status === "Pending" ? loan.requestedAmount ?? 0 : loan.outstandingBalance} onDark /></span>
          <span className="mt-2 block text-xs underline">View loan details</span>
        </summary>
        <dl className="mt-3 grid gap-2 border-t border-white/25 pt-3 text-sm">
          <div>Approved amount · {loan.status === "Pending" ? "Pending" : <Money value={loan.principalAmount} onDark />}</div>
          <div>Total repaid · <Money value={loan.totalRepaid} onDark /></div>
          <div>Approval date · {loan.approvedOn || "Not recorded"}</div>
          <div>Tenor · {loan.tenorMonths ? `${loan.tenorMonths} months` : "Not specified"}</div>
          {loan.remarks && <div>Remarks · {loan.remarks}</div>}
        </dl>
      </details>)}</div>
      {pages > 1 && <div className="mt-4"><Pagination pageNumber={page} totalPages={pages} totalCount={total} pageSize={size} onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1); }} /></div>}
    </>}
  </section>;
}
