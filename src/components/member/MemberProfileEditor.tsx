"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ApiError } from "@/lib/api-client";
import { patchMemberProfile, patchMyProfile, type MemberProfileData } from "@/lib/api/members";
import { createAdminProfileUpdateRequest } from "@/lib/api/profile-update-requests";
import { completeMemberName, enrolmentDate, profileChanges } from "@/lib/member-profile";
import type { Role } from "@/lib/roles";

export function MemberProfileEditor({ profile, role, onChanged, isSelf = false, permissionGranted = true, canSubmitRequest = true }: {
  profile: MemberProfileData; role: Role | null; onChanged: (profile: MemberProfileData) => void; isSelf?: boolean;
  permissionGranted?: boolean; canSubmitRequest?: boolean;
}) {
  const [name, setName] = useState(profile.name ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [phone, setPhone] = useState(profile.phoneNumber ?? "");
  const [month, setMonth] = useState(profile.joiningMonth && profile.joiningYear
    ? `${profile.joiningYear}-${String(profile.joiningMonth).padStart(2, "0")}` : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const ordinaryMember = profile.roles.includes("Member") && profile.roles.every((r) => r === "Member");
  const canEditByRole = role === "developer_superadmin" || role === "supervisor" || (role === "president" && isSelf) ||
    (role === "admin" && (ordinaryMember || isSelf));
  const canEdit = canEditByRole && (isSelf || permissionGranted);

  async function save(requestApproval: boolean, enrolmentOnly = false) {
    setError(null); setNotice(null);
    const allChanges = profileChanges(profile, name, email, phone, month);
    const changes = enrolmentOnly
      ? Object.fromEntries(Object.entries(allChanges).filter(([key]) => key === "joiningMonth" || key === "joiningYear")) as typeof allChanges
      : allChanges;
    if (!Object.keys(changes).length) { setNotice("No profile values have changed."); return; }
    if (changes.name !== undefined && !completeMemberName(changes.name)) {
      setError("Enter at least two fully written names, without numbers or initials replacing a name."); return;
    }
    if (month && (month > new Date().toISOString().slice(0, 7) || Number(month.slice(0, 4)) < 1900)) {
      setError("Enrolment date must be between January 1900 and the current month."); return;
    }
    if (requestApproval && (changes.email === null || changes.phoneNumber === null)) {
      setError("A request can propose a replacement contact. Ask a Supervisor to clear an existing contact directly."); return;
    }
    setBusy(true);
    try {
      if (requestApproval) {
        const proposed = { name: changes.name, email: changes.email ?? undefined, phoneNumber: changes.phoneNumber ?? undefined };
        if (!Object.values(proposed).some((value) => value !== undefined)) {
          setError("Use Save changes to update the enrolment date. Review requests cover name and contact corrections."); return;
        }
        const result = await createAdminProfileUpdateRequest(profile.userId, proposed);
        if (!result.success || !result.data) throw new Error(result.message || "The correction request could not be created.");
        setNotice("Correction submitted for Supervisor review. The current profile remains unchanged." +
          (changes.joiningMonth !== undefined ? " Use Save enrolment date to apply the date separately." : ""));
        setApprovalRequired(false);
      } else {
        const result = await (isSelf ? patchMyProfile(changes) : patchMemberProfile(profile.userId, changes));
        if (!result.success || !result.data) throw new Error(result.message || "The profile could not be updated.");
        onChanged(result.data);
        if (!enrolmentOnly) {
          setName(result.data.name ?? ""); setEmail(result.data.email ?? ""); setPhone(result.data.phoneNumber ?? "");
        }
        setApprovalRequired(false); setNotice(enrolmentOnly ? "Enrolment date updated. Other proposed changes have not been applied." : "Member profile updated.");
      }
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { code?: string } | null)?.code : undefined;
      if (code === "SUPERVISOR_APPROVAL_REQUIRED") {
        setApprovalRequired(true);
        setError("This member has activated their account. Submit name or contact changes for Supervisor review; save enrolment changes separately.");
      } else setError(err instanceof Error ? err.message : "Could not reach the server.");
    } finally { setBusy(false); }
  }

  return <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="font-heading text-lg font-bold text-heading">Member profile</h2>
        <p className="mt-1 text-sm text-brand-ink/60">Contact information and enrolment date.</p></div>
      {profile.isProfileComplete !== undefined && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${profile.isProfileComplete ? "bg-brand-green/15 text-brand-green" : "bg-brand-gold/15 text-brand-gold-dark"}`}>
        {profile.isProfileComplete ? "Profile complete" : "Needs attention"}</span>}
    </div>
    <dl className="my-4 grid grid-cols-2 gap-3 rounded-xl bg-brand-line/15 p-3 text-sm">
      <div><dt className="text-xs text-brand-ink/55">Membership number</dt><dd className="mt-1 font-semibold"><MembershipNumber value={profile.membershipNumber} fallback="Not recorded" /></dd></div>
      <div><dt className="text-xs text-brand-ink/55">Enrolment date</dt><dd className="mt-1 font-semibold">{enrolmentDate(profile.joiningMonth, profile.joiningYear)}</dd></div>
    </dl>
    {canEdit ? <form onSubmit={(event) => { event.preventDefault(); void save(false); }} className="flex flex-col gap-4">
      <Input id="member-name" label="Full name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} disabled={busy} />
      <Input id="member-email" label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
      <Input id="member-phone" label="Phone number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} placeholder="08012345678 or +2348012345678" />
      <div><Input id="member-enrolment" label="Enrolment date" type="month" min="1900-01" max={new Date().toISOString().slice(0, 7)} value={month} onChange={(e) => setMonth(e.target.value)} disabled={busy} />
        <p className="mt-1 text-xs text-brand-ink/55">Month and year of enrolment. Leave blank if not yet known.</p></div>
      {error && <p role="alert" className="text-sm font-semibold text-status-bad">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-brand-green/10 p-3 text-sm text-brand-green">{notice}</p>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
        {role === "admin" && canSubmitRequest && <><Button type="button" variant="outline" onClick={() => void save(true)} disabled={busy}>Request Supervisor review</Button><Button type="button" variant="ghost" onClick={() => void save(false, true)} disabled={busy}>Save enrolment date</Button></>}</div>
      {role === "admin" && <p className="text-xs text-brand-ink/60">Activated-member name and contact corrections require Supervisor approval.{approvalRequired ? " The proposed changes have not been applied." : ""}</p>}
    </form> : <p className="text-sm text-brand-ink/60">This profile is read-only for your role. {role === "admin" ? "Officer profiles must be managed by a Supervisor." : ""}</p>}
  </section>;
}
