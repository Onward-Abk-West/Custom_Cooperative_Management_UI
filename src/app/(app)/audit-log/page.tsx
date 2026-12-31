"use client";

import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { ApiError } from "@/lib/api-client";
import { AUDIT_TRAIL_CATALOG_FALLBACK, AUDIT_TRAIL_FALLBACK_SERVICES, listAuditTrail, listAuditTrailActions, listAuditTrailServices, type AuditTrailEntry, type AuditTrailServiceOption } from "@/lib/api/audit-trail";
import { listSocieties, type SocietySummary } from "@/lib/api/societies";
import { isSuperadmin, type Role } from "@/lib/roles";
import { readSessionInfo } from "@/lib/session";
import { Pagination } from "@/components/ui/Pagination";
import { usePageSize } from "@/lib/use-page-size";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSocietyPermissions } from "@/lib/use-society-permissions";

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
  const [services, setServices] = useState<AuditTrailServiceOption[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [societyId, setSocietyId] = useState("");
  const [owningService, setOwningService] = useState("");
  const [action, setAction] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = usePageSize(DEFAULT_PAGE_SIZE);
  const [items, setItems] = useState<AuditTrailEntry[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { session, ready } = useSessionInfo();
  const permissionSocietyId = isSuperadmin(role) ? societyId : session?.societyId ?? "";
  const permissions = useSocietyPermissions(permissionSocietyId, Boolean(permissionSocietyId));

  useEffect(() => {
    listAuditTrailServices().then((response) => {
      if (response.success && response.data?.length) setServices(response.data);
      else setServices(AUDIT_TRAIL_FALLBACK_SERVICES);
    }).catch(() => setServices(AUDIT_TRAIL_FALLBACK_SERVICES));
  }, []);

  useEffect(() => {
    setAction("");
    listAuditTrailActions(owningService || undefined).then((response) => {
      if (response.success && response.data) setActions(response.data.actions);
      else setActions(owningService ? AUDIT_TRAIL_CATALOG_FALLBACK[owningService] ?? [] : Object.values(AUDIT_TRAIL_CATALOG_FALLBACK).flat());
    }).catch(() => setActions(owningService ? AUDIT_TRAIL_CATALOG_FALLBACK[owningService] ?? [] : Object.values(AUDIT_TRAIL_CATALOG_FALLBACK).flat()));
  }, [owningService]);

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
      owningService: owningService || undefined,
      action: actions.includes(action) ? action : undefined,
      fromUtc: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      toUtc: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    }, pageNumber, pageSize).then((response) => {
      if (cancelled) return;
      if (!response.success || !response.data) {
        setError(response.message || "The audit trail could not be loaded.");
        return;
      }
      const normalizedItems = response.data.items.map((entry) => ({
        ...entry,
        owningService: entry.owningService || Object.entries(AUDIT_TRAIL_CATALOG_FALLBACK)
          .find(([, serviceActions]) => serviceActions.includes(entry.action))?.[0] || null,
      }));
      const legacyApi = response.data.items.every((entry) => !entry.owningService);
      const visibleItems = legacyApi && owningService
        ? normalizedItems.filter((entry) => entry.owningService === owningService)
        : normalizedItems;
      setItems(visibleItems);
      setTotalPages(legacyApi && owningService ? 1 : response.data.totalPages);
      setTotalCount(legacyApi && owningService ? visibleItems.length : response.data.totalCount);
    }).catch((err) => {
      if (!cancelled) setError(err instanceof ApiError ? err.message || "The audit trail could not be loaded." : "Could not reach the server.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [role, societyId, owningService, action, actions, fromDate, toDate, pageNumber, pageSize]);

  const inputClass = "w-full rounded-full border border-brand-line bg-brand-line/25 px-4 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:ring-2 focus:ring-brand-gold/30";
  const resetPage = (setter: (value: string) => void) => (value: string) => { setPageNumber(1); setter(value); };

  if (!isSuperadmin(role) && (!ready || permissions.loading)) return <p className="text-sm text-brand-ink/60">Loading audit permissions…</p>;
  if (!isSuperadmin(role) && !permissions.hasPermission("audit.view")) return <p role="alert" className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">You do not have permission to view the Audit Trail for this society.</p>;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header><h1 className="font-heading text-2xl font-bold text-heading">Audit Trail</h1><p className="mt-1 text-sm text-brand-ink/60">Recorded activity available to your assigned audit permission.</p></header>
      <div className="grid min-w-0 gap-3 rounded-2xl border border-brand-line bg-surface-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        {isSuperadmin(role) && <label className="min-w-0 text-sm font-semibold text-heading">Society<select value={societyId} onChange={(e) => resetPage(setSocietyId)(e.target.value)} className={`${inputClass} mt-1`}><option value="">All permitted societies</option>{societies.map((society) => <option key={society.id} value={society.id}>{society.name}</option>)}</select></label>}
        <label className="min-w-0 text-sm font-semibold text-heading">Owning service<select value={owningService} onChange={(e) => { setPageNumber(1); setOwningService(e.target.value); }} className={`${inputClass} mt-1`}><option value="">All services</option>{services.map((service) => <option key={service.key} value={service.key}>{service.name}</option>)}</select></label>
        <ActionPicker value={action} actions={actions} onChange={(value) => resetPage(setAction)(value)} inputClass={inputClass} />
        <label className="min-w-0 text-sm font-semibold text-heading">From<input type="date" value={fromDate} max={toDate || undefined} onChange={(e) => resetPage(setFromDate)(e.target.value)} className={`${inputClass} mt-1`} /></label>
        <label className="min-w-0 text-sm font-semibold text-heading">To<input type="date" value={toDate} min={fromDate || undefined} onChange={(e) => resetPage(setToDate)(e.target.value)} className={`${inputClass} mt-1`} /></label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm font-semibold text-status-bad">{error}</p>}
      {loading ? <div className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Loading audit trail…</div> : items.length === 0 && !error ? <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">No audit events match these filters.</div> : (
        <Table><TableHead><TableRow><TableHeaderCell>Occurred</TableHeaderCell><TableHeaderCell>Service</TableHeaderCell><TableHeaderCell>Actor</TableHeaderCell><TableHeaderCell>Action</TableHeaderCell><TableHeaderCell>Member</TableHeaderCell><TableHeaderCell>Entity</TableHeaderCell><TableHeaderCell>Society</TableHeaderCell></TableRow></TableHead><TableBody>{items.map((entry) => <TableRow key={entry.id}><TableCell className="whitespace-nowrap">{new Date(entry.occurredAtUtc).toLocaleString()}</TableCell><TableCell>{entry.owningService || "—"}</TableCell><TableCell><div className="flex flex-col"><span className="font-medium">{entry.actorName || "Unknown"}</span><span className="text-xs text-brand-ink/50">{entry.actorRole}</span></div></TableCell><TableCell>{entry.action}</TableCell><TableCell>{entry.memberName || "—"}</TableCell><TableCell><div className="flex flex-col"><span>{entry.affectedEntityName || entry.affectedEntityType}</span><span className="text-xs text-brand-ink/50">{entry.affectedEntityType}</span></div></TableCell><TableCell>{entry.societyName || "—"}</TableCell></TableRow>)}</TableBody></Table>
      )}
      <Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />
    </div>
  );
}

function ActionPicker({ value, actions, onChange, inputClass }: { value: string; actions: string[]; onChange: (value: string) => void; inputClass: string }) {
  const [open, setOpen] = useState(false);
  const filtered = actions.filter((item) => item.toLowerCase().includes(value.toLowerCase())).slice(0, 50);
  return <label className="relative min-w-0 text-sm font-semibold text-heading">Action
    <input value={value} onFocus={() => setOpen(true)} onChange={(event) => { onChange(event.target.value); setOpen(true); }} placeholder="Search actions" role="combobox" aria-expanded={open} aria-controls="audit-action-options" className={`${inputClass} mt-1`} />
    {open && <div id="audit-action-options" role="listbox" className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-2xl border border-brand-line bg-surface-card p-1 shadow-xl">
      <button type="button" role="option" aria-selected={!value} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(""); setOpen(false); }} className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-brand-line/30">All actions</button>
      {filtered.map((item) => <button type="button" role="option" aria-selected={item === value} key={item} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(item); setOpen(false); }} className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-brand-line/30">{item}</button>)}
      {filtered.length === 0 && <p className="px-3 py-2 text-sm font-normal text-brand-ink/60">No matching actions.</p>}
    </div>}
  </label>;
}
