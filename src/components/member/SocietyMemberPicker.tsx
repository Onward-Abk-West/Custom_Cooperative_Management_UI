"use client";

import { useEffect, useState } from "react";
import { listLoanMembers, type LoanMember } from "@/lib/api/loans";
import type { Role } from "@/lib/roles";

export function SocietyMemberPicker({ role, societyId, value, onChange, disabled = false }: {
  role: Role; societyId: string; value: string; onChange: (id: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [members, setMembers] = useState<LoanMember[]>([]);
  const [selected, setSelected] = useState<LoanMember | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!open || !societyId) return;
    let cancelled = false;
    setLoading(true); setError(""); setMembers([]);
    const timer = window.setTimeout(() => {
      listLoanMembers(role, societyId, search, page)
        .then((response) => {
          if (cancelled) return;
          if (!response.success || !response.data) throw new Error(response.message || "Member search failed.");
          setMembers(response.data.items);
          setPages(response.data.totalPages);
        })
        .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : "Member search failed."); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, role, societyId, page, search, retry]);

  const label = selected && selected.userId === value
    ? `${selected.name || selected.email || "Member"} · ${selected.membershipNumber || "No number"}` : "Search and select a member";
  return <div className="min-w-0">
    <span id="transaction-member-label" className="mb-1 block text-sm font-semibold text-heading">Member</span>
    <button type="button" aria-labelledby="transaction-member-label transaction-member-value" aria-expanded={open} aria-controls="transaction-member-panel" disabled={disabled}
      onClick={() => setOpen((current) => !current)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-brand-line bg-surface-card px-4 py-2.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand-gold disabled:opacity-60">
      <span id="transaction-member-value" className="min-w-0 break-words">{label}</span><span aria-hidden="true">{open ? "▴" : "▾"}</span>
    </button>
    {open && <div id="transaction-member-panel" className="mt-2 rounded-2xl border border-brand-line bg-surface-card p-3">
      <label htmlFor="transaction-member-search" className="mb-1 block text-xs font-semibold">Search members</label>
      <input id="transaction-member-search" type="search" autoFocus maxLength={100} value={search} placeholder="Name, email or member number"
        onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="min-h-11 w-full rounded-xl border border-brand-line bg-transparent px-3 text-base" />
      <div className="mt-2 max-h-56 overflow-y-auto overscroll-contain" aria-live="polite">
        {loading ? <p className="p-2 text-sm">Searching…</p> : error ? <p role="alert" className="p-2 text-sm text-status-bad">{error} <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>Retry</button></p> : members.length === 0 ? <p className="p-2 text-sm">No active members on this page.</p> : members.map((member) =>
          <button key={member.userId} type="button" onClick={() => { setSelected(member); onChange(member.userId); setOpen(false); }}
            className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-line/25 focus-visible:bg-brand-line/25">
            <span className="block font-semibold">{member.name || member.email || "Member"}</span>
            <span className="block break-words text-xs text-brand-ink/65">{member.membershipNumber || "No number"}{member.email ? ` · ${member.email}` : ""}</span>
          </button>)}
      </div>
      {pages > 1 && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>Page {page} of {pages}</span>
        <div className="flex gap-2"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((n) => n - 1)} className="min-h-11 rounded-lg border border-brand-line px-3 disabled:opacity-40">Previous</button><button type="button" disabled={page >= pages || loading} onClick={() => setPage((n) => n + 1)} className="min-h-11 rounded-lg border border-brand-line px-3 disabled:opacity-40">Next</button></div>
      </div>}
    </div>}
  </div>;
}
