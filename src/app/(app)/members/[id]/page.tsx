"use client";

import { useEffect, useState, use as usePromise } from "react";
import Link from "next/link";
import { Avatar } from "@/components/member/Avatar";
import { MemberRecordsViewer } from "@/components/member/MemberRecordsViewer";
import { MemberLoanSummary } from "@/components/member/MemberLoanSummary";
import { Button } from "@/components/ui/Button";
import { MemberProfileEditor } from "@/components/member/MemberProfileEditor";
import { confirmAction } from "@/lib/feedback";
import { ApiError } from "@/lib/api-client";
import { getMemberProfile, type MemberProfileData } from "@/lib/api/members";
import {
  changeMemberStatus,
  MEMBER_STATUS_VALUES,
  type MemberStatusValue,
} from "@/lib/api/member-status";
import {
  reissueMemberTemporaryCredential,
  type ReissuedCredentialData,
  type MemberCredentialScope,
} from "@/lib/api/member-temporary-credentials";
import { useSessionInfo } from "@/lib/use-session-info";
import { isSuperadmin, type Role } from "@/lib/roles";
import { useSocietyPermissions } from "@/lib/use-society-permissions";
import { archiveMember } from "@/lib/api/member-deletion";

type MemberManagementScope = "supervisor" | "developer-superadmin" | "onward-superadmin";

function managementScopeForRole(role: Role | null): MemberManagementScope | null {
  switch (role) {
    case "supervisor":
      return "supervisor";
    case "developer_superadmin":
      return "developer-superadmin";
    case "onward_superadmin":
      return "onward-superadmin";
    default:
      return null;
  }
}

/** Member profile viewing, scoped editing and credential management. */
export default function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: memberId } = usePromise(params);
  const [profile, setProfile] = useState<MemberProfileData | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const { session } = useSessionInfo();
  const role = session?.role ?? null;
  const scope = managementScopeForRole(role);
  const permissions = useSocietyPermissions(profile?.societyId ?? "", Boolean(role && profile));
  const canUpdateMember = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("members.update")));
  const canChangeMemberStatus = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("members.status.update")));
  const canReissueCredentials = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("members.credentials.reissue")));
  const canSubmitProfileRequest = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("profile-requests.submit")));
  const canDeleteMember = Boolean(role && (isSuperadmin(role) || permissions.hasPermission("members.delete")));

  useEffect(() => {
    let cancelled = false;
    getMemberProfile(memberId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) {
          setLoadError(response.message || "Member not found.");
          return;
        }
        setProfile(response.data);

      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof ApiError ? err.message || "Member not found." : "Could not reach the server."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  if (loading) {
    return <p className="text-sm text-brand-ink/60">Loading member…</p>;
  }

  if (loadError || !profile) {
    return (
      <p role="alert" className="text-sm font-semibold text-status-bad">
        {loadError || "Member not found."}
      </p>
    );
  }

  const displayName = profile.name || profile.email || profile.phoneNumber || "Member";

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div>
        <Link href="/members" className="text-sm font-medium text-brand-gold-dark hover:underline">
          ← Look up another member
        </Link>
        <div className="mt-3 flex flex-col gap-4 rounded-3xl border border-brand-line bg-surface-card p-4 sm:flex-row sm:items-center md:p-6">
          <Avatar pictureUrl={profile.profilePictureUrl} name={profile.name} email={profile.email} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-2xl font-bold text-heading">{displayName}</h1>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-brand-green/15 px-3 py-1 text-brand-green">
                {profile.status}
              </span>
              <span className="rounded-full bg-brand-line/40 px-3 py-1 text-brand-ink/70">
                {profile.roles.join(", ") || "No role"}
              </span>
            </div>
          </div>
          <dl className="flex flex-col gap-1 text-sm text-brand-ink/70 sm:items-end">
            {profile.email ? (
              <div className="break-all">
                <dt className="sr-only">Email</dt>
                <dd>{profile.email}</dd>
              </div>
            ) : null}
            {profile.phoneNumber ? (
              <div>
                <dt className="sr-only">Phone</dt>
                <dd>{profile.phoneNumber}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-bold text-heading">Financial records</h2>
        <MemberRecordsViewer
          forOfficer
          holder={displayName}
          holderPictureUrl={profile.profilePictureUrl}
          role={role ?? undefined}
          societyId={profile.societyId}
          memberId={memberId}
        />
      </section>

      {role && role !== "member" && <MemberLoanSummary key={memberId} role={role} societyId={profile.societyId} memberId={memberId} memberName={displayName} />}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <MemberProfileEditor key={profile.userId} profile={profile} role={role} permissionGranted={canUpdateMember} canSubmitRequest={canSubmitProfileRequest} onChanged={setProfile} />
        {role === "admin" && profile.roles.every((value) => value === "Member") && canReissueCredentials && <ReissueCredentialCard key={profile.userId} scope="admin" societyId={profile.societyId} memberId={memberId} />}

        {scope && (
          <div className="flex flex-col gap-6">
            {canChangeMemberStatus && <MemberStatusCard
              scope={scope}
              societyId={profile.societyId}
              memberId={memberId}
              currentStatus={profile.status}
              onChanged={(status) => setProfile((p) => (p ? { ...p, status } : p))}
            />}
            {canReissueCredentials && <ReissueCredentialCard key={profile.userId} scope={scope} societyId={profile.societyId} memberId={memberId} />}
            <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-5 text-sm text-brand-ink/70">
              Assign or revoke this member&apos;s Supervisor, President or Admin role from{" "}
              <Link href="/assign-roles" className="font-medium text-brand-gold-dark hover:underline">
                Role
              </Link>{" "}
              in the sidebar.
            </div>
          </div>
        )}
        {canDeleteMember && <MemberArchiveCard societyId={profile.societyId} memberId={memberId} memberName={displayName} onArchived={() => setProfile((current) => current ? { ...current, status: "Retired/Exited" } : current)} />}
      </div>
    </div>
  );
}

function MemberArchiveCard({ societyId, memberId, memberName, onArchived }: { societyId: string; memberId: string; memberName: string; onArchived: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function handleArchive() {
    if (!await confirmAction("Archive this member?", `This will deactivate ${memberName} and revoke active sessions. Financial, loan, and audit history will be preserved.`, "Archive member")) return;
    setBusy(true); setError(null);
    try {
      const response = await archiveMember(societyId, memberId);
      if (!response.success) { setError(response.message || "The member could not be archived."); return; }
      onArchived();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server.");
    } finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-status-bad/30 bg-surface-card p-5">
    <h2 className="font-heading text-lg font-bold text-status-bad">Archive member</h2>
    <p className="mt-1 text-sm text-brand-ink/60">Archives the member instead of physically deleting records, so financial and audit history remains intact.</p>
    <Button type="button" variant="outline" className="mt-4 border-status-bad/50 text-status-bad" disabled={busy} onClick={handleArchive}>{busy ? "Archiving…" : "Archive member"}</Button>
    {error && <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">{error}</p>}
  </section>;
}

function MemberStatusCard({
  scope,
  societyId,
  memberId,
  currentStatus,
  onChanged,
}: {
  scope: MemberManagementScope;
  societyId: string;
  memberId: string;
  currentStatus: string;
  onChanged: (status: string) => void;
}) {
  const initialStatus = (MEMBER_STATUS_VALUES as readonly string[]).includes(currentStatus)
    ? (currentStatus as MemberStatusValue)
    : MEMBER_STATUS_VALUES[0];
  const [status, setStatus] = useState<MemberStatusValue>(initialStatus);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (status === currentStatus) {
      setError("Select a different status to change it.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await changeMemberStatus(scope, societyId, memberId, status);
      if (!response.success || !response.data) {
        setError(response.message || "The member's status could not be changed.");
        return;
      }
      onChanged(response.data.status);
      setNotice(response.message || "Status changed.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message || "The member's status could not be changed."
          : "Could not reach the server."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <h2 className="font-heading text-lg font-bold text-heading">Status</h2>
      <p className="mt-1 text-sm text-brand-ink/60">Currently: {currentStatus}.</p>
      <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="member-status" className="mb-1 block text-sm font-semibold text-heading">
            New status
          </label>
          <select
            id="member-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as MemberStatusValue)}
            className="w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30"
          >
            {MEMBER_STATUS_VALUES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Changing…" : "Change status"}
        </Button>
      </form>
      {notice && <p className="mt-2 text-sm text-brand-green">{notice}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </section>
  );
}

function ReissueCredentialCard({
  scope,
  societyId,
  memberId,
}: {
  scope: MemberCredentialScope;
  societyId: string;
  memberId: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credential, setCredential] = useState<ReissuedCredentialData | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleReissue() {
    if (!await confirmAction("Reissue temporary credential?", "The previous credential will stop working. Share the replacement privately with this member.", "Reissue")) return;
    setError(null);
    setSubmitting(true);
    try {
      const response = await reissueMemberTemporaryCredential(scope, societyId, memberId);
      if (!response.success || !response.data) {
        setError(response.message || "The temporary credential could not be reissued.");
        return;
      }
      setCredential(response.data);
      setCopied(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message || "The temporary credential could not be reissued."
          : "Could not reach the server."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <h2 className="font-heading text-lg font-bold text-heading">Temporary credential</h2>
      <p className="mt-1 text-sm text-brand-ink/60">
        Re-issue a first-time-PIN-setup credential if the member never completed onboarding and
        the original was lost or expired. Rejected once the member has already set their own PIN.
      </p>

      {credential && (
        <div className="mt-4 rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4 text-sm">
          <p className="text-brand-ink/70">
            Temporary credential (expires{" "}
            {new Date(credential.temporaryCredentialExpiresAtUtc).toLocaleString()}):
          </p>
          <p className="mt-1 select-all break-all rounded-lg bg-brand-cream px-3 py-2 font-mono text-xs text-brand-ink">
            {credential.temporaryCredential}
          </p>
          <Button type="button" variant="outline" className="mt-3" onClick={async () => {
            try { await navigator.clipboard.writeText(credential.temporaryCredential); setCopied(true); }
            catch { setError("Copy is unavailable. Select and copy the credential above."); }
          }}>{copied ? "Copied" : "Copy credential"}</Button>
        </div>
      )}

      <Button type="button" disabled={submitting} onClick={handleReissue} className="mt-4">
        {submitting ? "Reissuing…" : "Reissue temporary credential"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </section>
  );
}
