"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { getSocietiesOverview, type SocietyOverviewItem } from "@/lib/api/societies";
import { FINANCIAL_CATEGORIES } from "@/lib/api/financial-transactions";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSociety } from "@/lib/society-context";
import { Money } from "@/components/money/MoneyPopup";

const categories = [...FINANCIAL_CATEGORIES, "Loan Repayment"];

export default function SocietiesPage() {
  const { session, ready } = useSessionInfo(); const { setSocietyId } = useSociety();
  const allowed = session?.role === "developer_superadmin" || session?.role === "onward_superadmin";
  const [items, setItems] = useState<SocietyOverviewItem[]>([]);
  const [search, setSearch] = useState(""); const [draftSearch, setDraftSearch] = useState("");
  const [pageNumber, setPageNumber] = useState(1); const [pageSize, setPageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0); const [totalPages, setTotalPages] = useState(1);
  const [view, setView] = useState("summary"); const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    // Reflect the lifecycle of the external paginated request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true); setError(null);
    getSocietiesOverview(pageNumber, pageSize, search).then((response) => {
      if (cancelled) return;
      if (!response.success || !response.data) throw new Error(response.message || "Could not load societies overview.");
      setItems(response.data.items); setTotalCount(response.data.totalCount); setTotalPages(Math.max(1, response.data.totalPages));
    }).catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not reach the server."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [allowed, pageNumber, pageSize, search, revision]);
  if (!ready) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  if (!allowed) return <p role="alert" className="rounded-xl border border-brand-line p-5">Societies overview is available to superadmins only.</p>;
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-brand-gold-dark">Superadmin overview</p><h1 className="mt-1 font-heading text-2xl font-bold text-heading">Societies overview</h1><p className="mt-1 text-sm text-brand-ink/60">{totalCount.toLocaleString()} societies · member counts and financial summaries.</p></div><div className="flex gap-2"><Button type="button" variant="outline" disabled={loading} onClick={() => setRevision((value) => value + 1)}>Refresh</Button>{session?.role === "developer_superadmin" && <Link href="/societies/new" className="rounded-full bg-brand-green px-5 py-3 text-sm font-semibold text-brand-cream">New society</Link>}</div></header>
    <form onSubmit={(event) => { event.preventDefault(); setSearch(draftSearch.trim()); setPageNumber(1); }} className="flex flex-wrap items-end gap-3 rounded-2xl border border-brand-line bg-surface-card p-4"><div className="min-w-0 flex-1"><Input id="society-search" label="Find a society" value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} maxLength={100} placeholder="Search by name or code" /></div><Button disabled={loading}>Search</Button><label className="text-sm font-semibold text-heading">Financial view<select aria-label="Financial view" className="mt-1 block rounded-full border border-brand-line bg-brand-cream px-4 py-3 text-sm" value={view} onChange={(event) => setView(event.target.value)}><option value="summary">Summary</option><option value="categories">All financial categories</option></select></label></form>
    <p className="text-xs text-brand-ink/60">Recorded totals sum transaction categories; they are not cash or available balances. Outstanding loans are shown separately. Scroll the table to compare all categories.</p>
    {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-4 text-sm text-status-bad">{error}</p>}
    {loading ? <p role="status" className="rounded-xl bg-surface-card p-8 text-sm">Loading societies…</p> : !error && items.length === 0 ? <p className="rounded-2xl border border-dashed border-brand-line p-8 text-center text-sm">No societies match this search.</p> : !error && <Table className={view === "categories" ? "min-w-[2800px]" : "min-w-[1050px]"}><TableHead><TableRow><TableHeaderCell>Society</TableHeaderCell><TableHeaderCell>Members</TableHeaderCell>{(view === "categories" ? categories : ["Shares", "Savings"]).map((category) => <TableHeaderCell key={category} className="text-right">{category}</TableHeaderCell>)}<TableHeaderCell className="text-right">Recorded total</TableHeaderCell><TableHeaderCell className="text-right">Outstanding loans</TableHeaderCell><TableHeaderCell>Active loans</TableHeaderCell><TableHeaderCell>Repayment rate</TableHeaderCell><TableHeaderCell>Transactions</TableHeaderCell><TableHeaderCell>Actions</TableHeaderCell></TableRow></TableHead><TableBody>{items.map((society) => <TableRow key={society.id}><TableCell><strong>{society.name}</strong><span className="mt-1 block text-xs text-brand-ink/55">{society.code || "Code not assigned"}</span></TableCell><TableCell className="font-semibold tabular-nums">{society.memberCount.toLocaleString()}</TableCell>{(view === "categories" ? categories : ["Shares", "Savings"]).map((category) => <TableCell key={category} className="text-right tabular-nums"><Money value={society.categoryTotals[category] ?? 0} /></TableCell>)}<TableCell className="text-right font-semibold"><Money value={society.totalAmount} /></TableCell><TableCell className="text-right"><Money value={society.loansOutstanding} /></TableCell><TableCell>{society.activeLoanCount}</TableCell><TableCell>{society.repaymentRate === null ? "—" : `${society.repaymentRate}%`}</TableCell><TableCell>{society.transactionCount.toLocaleString()}</TableCell><TableCell><div className="flex flex-col gap-2"><Link href="/members" onClick={() => setSocietyId(society.id)} className="font-semibold text-brand-green-deep hover:underline">View members</Link><Link href={`/societies/${society.id}`} className="font-semibold text-brand-gold-dark hover:underline">Manage society</Link></div></TableCell></TableRow>)}</TableBody></Table>}
    <Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />
  </div>;
}
