"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell } from "@/components/ui/Table";
import { listProfileCorrections, PROFILE_ISSUES, profileIssueLabel, type ProfileCorrectionPage } from "@/lib/api/profile-corrections";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSocietyPermissions } from "@/lib/use-society-permissions";

export default function ProfileCorrectionsPage() {
  const { session, ready } = useSessionInfo();
  const permissions = useSocietyPermissions(session?.societyId ?? "", ready);
  const allowed = permissions.hasPermission("profile-requests.view");
  const [draft, setDraft] = useState<number[]>([]);
  const [issues, setIssues] = useState<number[]>([]);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState<ProfileCorrectionPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    // Reset the pending indicator when the external request parameters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true); setError(null); setPage(null);
    listProfileCorrections(pageNumber, pageSize, issues).then((result) => {
      if (cancelled) return;
      if (!result.success || !result.data) throw new Error(result.message || "Could not load profile corrections.");
      setPage(result.data);
    }).catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not reach the server."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [allowed, issues, pageNumber, pageSize, revision]);
  if (!ready) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  if (!allowed) return <p role="alert" className="rounded-2xl border border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Profile corrections are available to society Admins.</p>;
  return <div className="flex min-w-0 flex-col gap-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-brand-gold-dark">Membership administration</p>
      <h1 className="font-heading text-2xl font-bold text-heading">Profile corrections</h1>
      <p className="mt-1 text-sm text-brand-ink/60">Resolve missing contacts, incomplete names and enrolment dates in your society.</p>
    </div><Button variant="outline" onClick={() => setRevision((v) => v + 1)} disabled={loading}>Refresh</Button></header>
    <form onSubmit={(e) => { e.preventDefault(); setIssues([...draft]); setPageNumber(1); }} className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <fieldset><legend className="text-sm font-semibold text-heading">Filter by issue</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{PROFILE_ISSUES.map((issue) => <label key={issue.value} className="flex items-center gap-2 text-sm text-brand-ink/75">
          <input type="checkbox" checked={draft.includes(issue.value)} onChange={(e) => setDraft((current) => e.target.checked ? [...current, issue.value] : current.filter((value) => value !== issue.value))} className="accent-brand-green" />{issue.label}
        </label>)}</div></fieldset>
      <div className="mt-4 flex gap-2"><Button disabled={loading}>Apply filters</Button><Button type="button" variant="outline" onClick={() => { setDraft([]); setIssues([]); setPageNumber(1); }}>Clear</Button></div>
    </form>
    {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-4 text-sm text-status-bad">{error}</p>}
    {loading ? <div role="status" className="rounded-2xl border border-brand-line bg-surface-card p-8 text-sm text-brand-ink/60">Loading member profiles…</div>
      : page?.items.length ? <Table><TableHead><TableRow><TableHeaderCell>Member</TableHeaderCell><TableHeaderCell>Membership number</TableHeaderCell><TableHeaderCell>Needs attention</TableHeaderCell><TableHeaderCell>Action</TableHeaderCell></TableRow></TableHead><TableBody>{page.items.map((member) => <TableRow key={member.userId}>
        <TableCell className="font-semibold">{member.name || "Name not recorded"}</TableCell><TableCell><MembershipNumber value={member.membershipNumber} fallback="Not recorded" /></TableCell>
        <TableCell><div className="flex flex-wrap gap-2">{member.issues.map((issue) => <span key={issue} className="rounded-full bg-brand-gold/15 px-2.5 py-1 text-xs font-medium text-brand-gold-dark">{profileIssueLabel(issue)}</span>)}</div></TableCell>
        <TableCell><Link className="whitespace-nowrap font-semibold text-brand-green-deep hover:underline" href={`/members/${member.userId}`}>Review profile →</Link></TableCell>
      </TableRow>)}</TableBody></Table> : !error && <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-8 text-center"><h2 className="font-heading font-bold text-heading">No profiles need these corrections</h2><p className="mt-2 text-sm text-brand-ink/60">Clear the filters to review every outstanding profile issue.</p></div>}
    {page && <Pagination pageNumber={page.pageNumber} pageSize={pageSize} totalCount={page.totalCount} totalPages={Math.max(1, page.totalPages)} onPageChange={setPageNumber} onPageSizeChange={(size) => { setPageSize(size); setPageNumber(1); }} />}
  </div>;
}
