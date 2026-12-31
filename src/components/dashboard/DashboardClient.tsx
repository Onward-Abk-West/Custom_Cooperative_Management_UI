"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart } from "@/components/dashboard/BarChart";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { Money } from "@/components/money/MoneyPopup";
import { ApiError } from "@/lib/api-client";
import { getFinancialSummary, type FinancialSummaryData } from "@/lib/api/financial-summary";
import { listSocietyMembers } from "@/lib/api/society-members";
import { effectiveRole, readSessionInfo } from "@/lib/session";
import { isSuperadmin, type Role } from "@/lib/roles";
import { useSociety } from "@/lib/society-context";
import { usePendingPinResetCount } from "@/lib/use-pending-pin-resets";
import { listFinancialTransactions, type FinancialTransactionListItem } from "@/lib/api/financial-transactions";
import { Pagination } from "@/components/ui/Pagination";
import { usePageSize } from "@/lib/use-page-size";
import { useSocietyPermissions } from "@/lib/use-society-permissions";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";

const SAVINGS_CATEGORIES = new Set([
  "Savings", "Car Loan Savings", "B. Loan Savings", "Okada Loan Savings",
  "Special Savings", "Land Savings",
]);

function PendingPinResetsCard({ role, societyId }: { role: Role; societyId: string }) {
  const { count, error } = usePendingPinResetCount(role, societyId, true);
  if (count === null && !error) return null;

  return <Link href="/pin-resets" className="flex items-center justify-between gap-3 rounded-2xl border border-brand-line bg-surface-card p-4 transition hover:border-brand-gold">
    <div>
      <p className="text-sm font-bold text-heading">Pending PIN reset requests</p>
      <p className="mt-0.5 text-xs text-brand-ink/60">{isSuperadmin(role) ? "For the society selected in the sidebar." : "For your society."}</p>
    </div>
    {error ? <span className="text-xs font-semibold text-status-bad">{error}</span> : <span className={`inline-flex min-w-9 items-center justify-center rounded-full px-3 py-1.5 text-sm font-bold ${count && count > 0 ? "bg-status-bad text-white" : "bg-brand-line/30 text-brand-ink/60"}`}>{count}</span>}
  </Link>;
}

export function DashboardClient({ roleOverride }: { roleOverride?: Role } = {}) {
  const [role, setRole] = useState<Role | null>(null);
  const [ownSocietyId, setOwnSocietyId] = useState("");
  const [summary, setSummary] = useState<FinancialSummaryData | null>(null);
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const { societyId: switchedSocietyId } = useSociety();
  const societyId = role && isSuperadmin(role) ? switchedSocietyId : ownSocietyId;
  const permissions = useSocietyPermissions(societyId, Boolean(role && societyId));

  useEffect(() => {
    const info = readSessionInfo();
    setRole(roleOverride ?? (info ? effectiveRole(info) : null));
    setOwnSocietyId(info?.societyId ?? "");
  }, [roleOverride]);

  useEffect(() => {
    if (!role || !societyId || permissions.loading ||
        (!isSuperadmin(role) && !permissions.hasPermission("financial.records.view"))) {
      setSummary(null);
      setMemberCount(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function loadDashboard() {
      try {
        const [financialResponse, firstMemberPage] = await Promise.all([
          getFinancialSummary(role!, societyId),
          listSocietyMembers(societyId, 1, 100),
        ]);
        if (!financialResponse.success || !financialResponse.data) {
          throw new Error(financialResponse.message || "Financial summary could not be loaded.");
        }
        if (!firstMemberPage.success || !firstMemberPage.data) {
          throw new Error(firstMemberPage.message || "Society members could not be loaded.");
        }

        const pages = firstMemberPage.data.totalPages;
        const rest = pages > 1
          ? await Promise.all(Array.from({ length: pages - 1 }, (_, index) =>
              listSocietyMembers(societyId, index + 2, 100)))
          : [];
        const memberPages = [firstMemberPage, ...rest];
        if (memberPages.some((page) => !page.success || !page.data)) {
          throw new Error("The complete society roster could not be loaded.");
        }
        const count = memberPages.reduce((total, page) => total +
          (page.data?.items.filter((item) => item.roles.includes("Member")).length ?? 0), 0);

        if (cancelled) return;
        setSummary(financialResponse.data);
        setMemberCount(count);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Dashboard data could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDashboard();
    return () => { cancelled = true; };
  }, [role, societyId, reload, permissions.loading, permissions.permissionKeys.join("|")]);

  const totals = useMemo(() => {
    const categories = summary?.categoryTotals ?? [];
    return categories.filter((item) => SAVINGS_CATEGORIES.has(item.category))
      .reduce((total, item) => total + item.totalAmount, 0);
  }, [summary]);

  const canHandlePinResets = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("pin-resets.view")));

  if (!role) return <p className="text-sm text-brand-ink/60">Loading dashboard…</p>;
  if (permissions.loading) return <p className="text-sm text-brand-ink/60">Loading dashboard permissions…</p>;
  if (!isSuperadmin(role) && !permissions.hasPermission("financial.records.view")) {
    return <p className="text-sm text-brand-ink/60">Your society dashboard is not enabled for your current permissions.</p>;
  }
  if (!isSuperadmin(role) && !["admin", "supervisor", "president"].includes(role)) {
    return <p className="text-sm text-brand-ink/60">Dashboard data is not available for your role.</p>;
  }
  if (isSuperadmin(role) && !societyId) {
    return <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/65">Choose a society from the sidebar switcher to view its dashboard.</div>;
  }
  if (!societyId) {
    return <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/65">Your society could not be determined from your session. Try signing in again.</div>;
  }

  const categories = [...(summary?.categoryTotals ?? [])].filter((item) => item.transactionCount > 0);
  if (summary && !categories.some((item) => item.category === "Shares")) {
    categories.push({ category: "Shares", totalAmount: 0, transactionCount: 0 });
  }
  categories.sort((a, b) => b.totalAmount - a.totalAmount);

  return <div className="flex min-w-0 flex-col gap-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading">Dashboard</h1>
        <p className="mt-1 text-sm text-brand-ink/60">{summary?.societyName ?? "Society overview"} · All-time figures</p>
      </div>
      <button type="button" onClick={() => setReload((value) => value + 1)} disabled={loading} className="rounded-full border border-brand-line px-4 py-2 text-sm font-semibold text-brand-ink transition hover:border-brand-gold disabled:opacity-50">{loading ? "Refreshing…" : "Refresh"}</button>
    </header>

    {canHandlePinResets && <PendingPinResetsCard role={role} societyId={societyId} />}

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-bad/30 bg-status-bad/5 p-4 text-sm text-status-bad"><p>{error}</p><button type="button" onClick={() => setReload((value) => value + 1)} className="font-semibold underline">Try again</button></div>}

    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Total savings" money={summary ? totals : undefined} value={summary ? undefined : loading ? "Loading…" : "N/A"} note="Savings categories recorded to date" tone="green" accent="var(--stat-green)" valueColor="var(--stat-green)" />
      <StatCard label="Loans outstanding" money={summary ? summary.loansOutstanding ?? 0 : undefined} value={summary ? undefined : loading ? "Loading…" : "N/A"} note={summary ? `${summary.activeLoanCount ?? 0} active loans${summary.activeBorrowerCount !== undefined ? ` across ${summary.activeBorrowerCount} members` : ""}` : "Loan balance data is unavailable"} tone="red" accent="var(--stat-red)" valueColor="var(--stat-red)" />
      <StatCard label="Total members" value={memberCount === null ? (loading ? "Loading…" : "N/A") : memberCount.toLocaleString()} note="Users with the Member role in this society" tone="blue" accent="var(--stat-blue)" valueColor="var(--stat-blue)" />
      <StatCard label="Repayment rate" value={summary?.repaymentRate == null ? (summary ? "N/A" : loading ? "Loading…" : "N/A") : `${summary.repaymentRate}%`} note={summary?.repaymentRate == null ? "No disbursed loans to calculate a rate" : "Repaid amount against all disbursed loans"} tone="gold" accent="var(--stat-gold)" valueColor="var(--stat-gold)" />
    </div>

    {summary && <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="rounded-2xl border border-brand-line bg-surface-card p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-label">Financial records</p>
        <p className="mt-2 text-2xl font-bold tabular-nums text-heading">{summary.transactionCount.toLocaleString()}</p>
        <p className="mt-1 text-xs text-brand-ink/55">{summary.transactionCount === 1 ? "record" : "records"} · all time</p>
        <div className="mt-4 border-t border-brand-line pt-3">
          <p className="text-xs text-brand-ink/55">Recorded category value</p>
          <Money value={summary.totalAmount} className="mt-1 text-lg font-bold text-heading" />
        </div>
      </div>
      <ChartCard title="Financial records by category" caption="All-time totals returned by the society financial-summary endpoint" table={{
        headers: ["Category", "Records", "Amount"],
        rows: categories.map((item) => [item.category, item.transactionCount.toLocaleString(), <Money key={item.category} value={item.totalAmount} />]),
      }}>
        {categories.length > 0 ? <BarChart data={categories.map((item) => ({ label: item.category, value: item.totalAmount }))} colors={["var(--stat-green)", "var(--stat-red)", "var(--stat-blue)", "var(--stat-gold)"]} /> : <p className="rounded-xl bg-brand-line/15 p-4 text-sm text-brand-ink/55">No financial records have been recorded for this society yet.</p>}
      </ChartCard>
    </section>}

    <DashboardTransactionHistory role={role} societyId={societyId} />

    {!summary && loading && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading dashboard data">{[0, 1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl border border-brand-line bg-surface-card" />)}</div>}
  </div>;
}

function DashboardTransactionHistory({ role, societyId }: { role: Role; societyId: string }) {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = usePageSize(10);
  const [items, setItems] = useState<FinancialTransactionListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setPageNumber(1); }, [societyId]);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    listFinancialTransactions(role, societyId, {}, pageNumber, pageSize)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) throw new Error(response.message || "Transaction history is unavailable.");
        setItems(response.data.items); setTotalCount(response.data.totalCount); setTotalPages(response.data.totalPages);
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Transaction history is unavailable."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, societyId, pageNumber, pageSize]);

  return <section className="min-w-0 rounded-2xl bg-surface-card p-4 sm:p-5">
    <header className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 className="font-heading text-lg font-bold text-heading">Transaction history</h2><p className="mt-1 text-xs text-brand-ink/55">{totalCount.toLocaleString()} recorded transactions · newest first</p></div></header>
    {error ? <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p> : loading ? <div className="animate-pulse p-4 text-sm text-brand-ink/55">Loading transaction history…</div> : items.length === 0 ? <p className="rounded-xl bg-brand-line/10 p-4 text-sm text-brand-ink/55">No transactions have been recorded for this society.</p> : <Table borderless className="min-w-[650px]"><TableHead className="border-b border-brand-line/70 bg-transparent"><TableRow><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Member</TableHeaderCell><TableHeaderCell>Category</TableHeaderCell><TableHeaderCell className="text-right">Amount</TableHeaderCell><TableHeaderCell>Reference</TableHeaderCell></TableRow></TableHead><TableBody>{items.map((item) => <TableRow key={item.id}><TableCell className="whitespace-nowrap">{item.transactionDate}</TableCell><TableCell>{item.memberName}{item.membershipNumber && <span className="ml-2 text-xs text-brand-ink/50"><MembershipNumber value={item.membershipNumber} /></span>}</TableCell><TableCell>{item.category}</TableCell><TableCell className="text-right font-semibold tabular-nums"><Money value={item.amount} label={item.category} /></TableCell><TableCell>{item.referenceNumber ?? "—"}</TableCell></TableRow>)}</TableBody></Table>}
    {!error && <div className="mt-4"><Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} /></div>}
  </section>;
}
