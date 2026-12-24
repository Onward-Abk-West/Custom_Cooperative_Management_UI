"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { confirmAction, showSuccess } from "@/lib/feedback";
import { getMemberProfile, type MemberProfileData } from "@/lib/api/members";
import { listPendingProfileUpdateRequests, approveProfileUpdateRequest, rejectProfileUpdateRequest, type ProfileUpdateRequestData } from "@/lib/api/profile-update-requests";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSocietyPermissions } from "@/lib/use-society-permissions";

export default function ProfileRequests() {
  const { session, ready } = useSessionInfo();
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [items, setItems] = useState<ProfileUpdateRequestData[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<ProfileUpdateRequestData | null>(null);
  const [current, setCurrent] = useState<MemberProfileData | null>(null);
  const [currentError, setCurrentError] = useState<string | null>(null);
  const permissions = useSocietyPermissions(session?.societyId ?? "", ready);
  const allowed = Boolean(session && (session.roles?.some((item) => ["supervisor", "president", "admin"].includes(item)) || ["supervisor", "president", "admin"].includes(session.role))) &&
    permissions.hasPermission("profile-requests.view");
  const canApprove = permissions.hasPermission("profile-requests.approve");
  const canReject = permissions.hasPermission("profile-requests.reject");
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    // Reset the pending indicator when the external request parameters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true); setError(null);
    listPendingProfileUpdateRequests(pageNumber, pageSize).then((response) => {
      if (cancelled) return;
      if (!response.success || !response.data) throw new Error(response.message || "Could not load correction requests.");
      setItems(response.data.items); setTotalCount(response.data.totalCount); setTotalPages(Math.max(1, response.data.totalPages));
      if (response.data.totalPages > 0 && pageNumber > response.data.totalPages) setPageNumber(response.data.totalPages);
    }).catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not reach the server."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [allowed, pageNumber, pageSize, revision]);
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    getMemberProfile(selected.userId).then((response) => {
      if (!cancelled) { if (!response.success || !response.data) throw new Error(response.message || "Current profile is unavailable."); setCurrent(response.data); }
    }).catch((err) => { if (!cancelled) setCurrentError(err instanceof Error ? err.message : "Current profile could not be loaded."); });
    return () => { cancelled = true; };
  }, [selected]);

  async function review(request: ProfileUpdateRequestData, approve: boolean) {
    if (request.userId === session?.userId || request.requestedByUserId === session?.userId) return;
    if (!await confirmAction(`${approve ? "Approve" : "Reject"} this correction?`, approve ? "The proposed changes will be applied to the member profile." : "The member profile will remain unchanged.", approve ? "Approve" : "Reject")) return;
    setActingId(request.requestId); setError(null);
    try {
      const response = await (approve ? approveProfileUpdateRequest(request.requestId) : rejectProfileUpdateRequest(request.requestId));
      if (!response.success) throw new Error(response.message || "Could not review this request.");
      setSelected(null); setRevision((v) => v + 1);
      await showSuccess(approve ? "Profile correction approved" : "Profile correction rejected", "The request has been processed.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reach the server."); }
    finally { setActingId(null); }
  }
  if (!ready) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  if (!allowed) return <p role="alert" className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Only a Supervisor can review profile correction requests.</p>;
  return <div className="flex flex-col gap-6">
    <header className="flex flex-wrap justify-between gap-3"><div><p className="mb-1 text-xs font-semibold uppercase tracking-widest text-brand-gold-dark">Supervisor review</p><h1 className="font-heading text-2xl font-bold text-heading">Profile update requests</h1><p className="mt-1 text-sm text-brand-ink/60">Compare proposed corrections before approving. {totalCount} pending in your society.</p></div><Button variant="outline" onClick={() => setRevision((v) => v + 1)} disabled={loading}>Refresh</Button></header>
    {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
    {loading ? <p role="status" className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Loading requests…</p> : items.length === 0 ? <div className="rounded-2xl border border-dashed border-brand-line p-8 text-center text-sm text-brand-ink/60">No pending profile update requests.</div> :
      <Table><TableHead><TableRow><TableHeaderCell>Member</TableHeaderCell><TableHeaderCell>Proposed changes</TableHeaderCell><TableHeaderCell>Requested</TableHeaderCell><TableHeaderCell>Action</TableHeaderCell></TableRow></TableHead><TableBody>{items.map((request) => {
        const self = request.userId === session?.userId || request.requestedByUserId === session?.userId;
        return <TableRow key={request.requestId}><TableCell><Link href={`/members/${request.userId}`} className="font-semibold text-brand-green-deep hover:underline">{request.proposedName || "View member"}</Link><span className="mt-1 block font-mono text-xs text-brand-ink/50">{request.userId.slice(0, 8)}</span></TableCell><TableCell><div className="space-y-1">{request.proposedName && <p>Name: {request.proposedName}</p>}{request.proposedEmail && <p className="break-all">Email: {request.proposedEmail}</p>}{request.proposedPhoneNumber && <p>Phone: {request.proposedPhoneNumber}</p>}</div></TableCell><TableCell>{new Date(request.requestedAtUtc).toLocaleString()}<span className="mt-1 block text-xs text-brand-ink/55">{request.requestedByUserId ? `By ${request.requestedByUserId.slice(0, 8)}` : "Member request"}</span></TableCell><TableCell><Button variant="outline" disabled={actingId !== null} onClick={() => { setCurrent(null); setCurrentError(null); setSelected(request); }}>Review</Button>{self && <p className="mt-2 text-xs text-brand-gold-dark">Another Supervisor must review this request.</p>}</TableCell></TableRow>;
      })}</TableBody></Table>}
    <Pagination pageNumber={pageNumber} pageSize={pageSize} totalCount={totalCount} totalPages={totalPages} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />
    {selected && <section className="rounded-2xl border border-brand-gold/40 bg-surface-card p-5" aria-labelledby="correction-review" tabIndex={-1}>
      <div className="flex items-start justify-between gap-3"><div><h2 id="correction-review" className="font-heading text-lg font-bold text-heading">Review proposed changes</h2><p className="mt-1 text-xs text-brand-ink/55">Request {selected.requestId}</p></div><Button variant="ghost" onClick={() => setSelected(null)} disabled={actingId !== null}>Close</Button></div>
      {currentError ? <p role="alert" className="mt-4 text-sm text-status-bad">{currentError}</p> : !current ? <p role="status" className="mt-4 text-sm text-brand-ink/60">Loading current profile…</p> :
        <div className="mt-4"><Table><TableHead><TableRow><TableHeaderCell>Field</TableHeaderCell><TableHeaderCell>Current</TableHeaderCell><TableHeaderCell>Proposed</TableHeaderCell></TableRow></TableHead><TableBody>{[["Name", current.name, selected.proposedName], ["Email", current.email, selected.proposedEmail], ["Phone", current.phoneNumber, selected.proposedPhoneNumber]].map(([label, before, after]) => <TableRow key={label}><TableCell className="font-semibold">{label}</TableCell><TableCell>{before || "Not recorded"}</TableCell><TableCell className={after ? "font-semibold text-brand-green" : "text-brand-ink/50"}>{after || "Unchanged"}</TableCell></TableRow>)}</TableBody></Table></div>}
      <div className="mt-4 flex gap-2"><Button disabled={!canApprove || !current || actingId !== null || selected.userId === session?.userId || selected.requestedByUserId === session?.userId} onClick={() => void review(selected, true)}>Approve correction</Button><Button variant="outline" disabled={!canReject || actingId !== null || selected.userId === session?.userId || selected.requestedByUserId === session?.userId} onClick={() => void review(selected, false)}>Reject</Button></div>
    </section>}
  </div>;
}
