"use client";

import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { ApiError } from "@/lib/api-client";
import { listAuditTrail, type AuditTrailEntry } from "@/lib/api/audit-trail";
import { listSocieties, type SocietySummary } from "@/lib/api/societies";
import { isSuperadmin, type Role } from "@/lib/roles";
import { readSessionInfo } from "@/lib/session";
import { Pagination } from "@/components/ui/Pagination";
import { usePageSize } from "@/lib/use-page-size";

const DEFAULT_PAGE_SIZE = 25;

export default function AuditTrailPage() {
  const [role, setRole] = useState<Role | null>(null);
  useEffect(() => {
    const session = readSessionInfo();
    if (session?.role === "developer_superadmin" || session?.role === "onward_superadmin" || session?.role === "supervisor") setRole(session.role);
  }, []);
  if (!role) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  return <AuditTrailView role={role} />;
}

function AuditTrailView({ role }: { role: Role }) {
  const [societies, setSocieties] = useState<SocietySummary[]>([]);
  const [societyId, setSocietyId] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = usePageSize(DEFAULT_PAGE_SIZE);
  const [items, setItems] = useState<AuditTrailEntry[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperadmin(role)) return;
    listSocieties(1, 100).then((response) => {
      if (response.success && response.data) setSocieties(response.data.items);
    }).catch(() => undefined);
  }, [role]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    listAuditTrail({
      societyId: isSuperadmin(role) ? societyId : undefined,
      action,
      search,
      fromUtc: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      toUtc: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    }, pageNumber, pageSize).then((response) => {
      if (cancelled) return;
      if (!response.success || !response.data) {
        setError(response.message || "The audit trail could not be loaded.");
        return;
      }
      setItems(response.data.items);
      setTotalPages(response.data.totalPages);
      setTotalCount(response.data.totalCount);
    }).catch((err) => {
      if (!cancelled) setError(err instanceof ApiError ? err.message || "The audit trail could not be loaded." : "Could not reach the server.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [role, societyId, action, search, fromDate, toDate, pageNumber, pageSize]);

  const inputClass = "w-full rounded-full border border-brand-line bg-brand-line/25 px-4 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/30";
  const resetPage = (setter: (value: string) => void) => (value: string) => { setPageNumber(1); setter(value); };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header><h1 className="font-heading text-2xl font-bold text-heading">Audit Trail</h1><p className="mt-1 text-sm text-brand-ink/60">Recorded activity available to your assigned audit permission.</p></header>
      <div className="grid min-w-0 gap-3 rounded-2xl border border-brand-line bg-surface-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        {isSuperadmin(role) && <label className="min-w-0 text-sm font-semibold text-heading">Society<select value={societyId} onChange={(e) => resetPage(setSocietyId)(e.target.value)} className={`${inputClass} mt-1`}><option value="">All permitted societies</option>{societies.map((society) => <option key={society.id} value={society.id}>{society.name}</option>)}</select></label>}
        <label className="min-w-0 text-sm font-semibold text-heading">Action<input value={action} onChange={(e) => resetPage(setAction)(e.target.value)} placeholder="e.g. Member.Created" className={`${inputClass} mt-1`} /></label>
        <label className="min-w-0 text-sm font-semibold text-heading">Search<input value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} placeholder="Actor or entity" className={`${inputClass} mt-1`} /></label>
        <label className="min-w-0 text-sm font-semibold text-heading">From<input type="date" value={fromDate} max={toDate || undefined} onChange={(e) => resetPage(setFromDate)(e.target.value)} className={`${inputClass} mt-1`} /></label>
        <label className="min-w-0 text-sm font-semibold text-heading">To<input type="date" value={toDate} min={fromDate || undefined} onChange={(e) => resetPage(setToDate)(e.target.value)} className={`${inputClass} mt-1`} /></label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm font-semibold text-status-bad">{error}</p>}
      {loading ? <div className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Loading audit trail…</div> : items.length === 0 && !error ? <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">No audit events match these filters.</div> : (
        <Table><TableHead><TableRow><TableHeaderCell>Occurred</TableHeaderCell><TableHeaderCell>Actor</TableHeaderCell><TableHeaderCell>Action</TableHeaderCell><TableHeaderCell>Entity</TableHeaderCell><TableHeaderCell>Society</TableHeaderCell></TableRow></TableHead><TableBody>{items.map((entry) => <TableRow key={entry.id}><TableCell className="whitespace-nowrap">{new Date(entry.occurredAtUtc).toLocaleString()}</TableCell><TableCell><div className="flex flex-col"><span className="font-medium">{entry.actorName || "Unknown"}</span><span className="text-xs text-brand-ink/50">{entry.actorRole}</span></div></TableCell><TableCell>{entry.action}</TableCell><TableCell><div className="flex flex-col"><span>{entry.affectedEntityName || entry.affectedEntityType}</span><span className="text-xs text-brand-ink/50">{entry.affectedEntityType}</span></div></TableCell><TableCell>{entry.societyName || "—"}</TableCell></TableRow>)}</TableBody></Table>
      )}
      <Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />
    </div>
  );
}
