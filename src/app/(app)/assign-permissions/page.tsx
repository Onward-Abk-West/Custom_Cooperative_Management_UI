"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { listSocietyMembers, type SocietyMemberSummary } from "@/lib/api/society-members";
import {
  getSocietyPermissionAssignment,
  replaceSocietyPermissionAssignment,
  type SocietyPermissionAssignmentData,
} from "@/lib/api/permissions";
import { readSessionInfo } from "@/lib/session";
import { useSociety } from "@/lib/society-context";
import { isSuperadmin, type Role } from "@/lib/roles";
import { Button } from "@/components/ui/Button";

function memberLabel(member: SocietyMemberSummary) {
  return member.name || member.email || member.phoneNumber || "Member";
}

export default function AssignPermissionsPage() {
  const { societyId: switchedSocietyId } = useSociety();
  const [role, setRole] = useState<Role | null>(null);
  const [ownSocietyId, setOwnSocietyId] = useState("");

  useEffect(() => {
    const session = readSessionInfo();
    setRole(session?.role ?? null);
    setOwnSocietyId(session?.societyId ?? "");
  }, []);

  if (!role) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  const societyId = isSuperadmin(role) ? switchedSocietyId : ownSocietyId;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading">Assign Permissions</h1>
        <p className="mt-1 max-w-3xl text-sm text-brand-ink/60">
          Give a society Supervisor, President or Admin the extra capabilities they need. The
          assignment is limited to the selected society. Superadmin-only permissions are shown for
          visibility but can never be delegated.
        </p>
      </div>
      {!societyId ? (
        <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">
          Choose a society from the sidebar switcher to manage its permissions.
        </div>
      ) : (
        <PermissionAssignmentPanel societyId={societyId} />
      )}
    </div>
  );
}

function PermissionAssignmentPanel({ societyId }: { societyId: string }) {
  const [members, setMembers] = useState<SocietyMemberSummary[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [assignment, setAssignment] = useState<SocietyPermissionAssignmentData | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingAssignment, setLoadingAssignment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listSocietyMembers(societyId, 1, 100, search.trim())
      .then((response) => {
        if (!cancelled) {
          if (!response.success || !response.data) setError(response.message || "Members could not be loaded.");
          else setMembers(response.data.items);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not reach the server.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [societyId, search]);

  useEffect(() => {
    if (!selectedUserId) { setAssignment(null); setSelectedKeys([]); return; }
    let cancelled = false;
    setLoadingAssignment(true);
    setError(null);
    getSocietyPermissionAssignment(societyId, selectedUserId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) setError(response.message || "Permissions could not be loaded.");
        else {
          setAssignment(response.data);
          setSelectedKeys(response.data.assignedPermissionKeys);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not reach the server.");
      })
      .finally(() => { if (!cancelled) setLoadingAssignment(false); });
    return () => { cancelled = true; };
  }, [societyId, selectedUserId]);

  const selectedMember = useMemo(
    () => members.find((member) => member.userId === selectedUserId),
    [members, selectedUserId]
  );
  const canAssign = !!selectedMember?.roles.some((item) => ["Supervisor", "President", "Admin"].includes(item));

  function toggle(key: string, checked: boolean) {
    setSelectedKeys((current) => checked ? [...current, key] : current.filter((item) => item !== key));
  }

  async function save() {
    if (!selectedUserId || !canAssign) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      const response = await replaceSocietyPermissionAssignment(societyId, selectedUserId, selectedKeys);
      if (!response.success || !response.data) { setError(response.message || "Permissions could not be saved."); return; }
      setAssignment(response.data);
      setSelectedKeys(response.data.assignedPermissionKeys);
      setNotice("Permissions saved for this society.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server.");
    } finally { setSaving(false); }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(260px,340px)_1fr]">
      <section className="rounded-2xl border border-brand-line bg-surface-card p-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-brand-ink">
          Find a society officer
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or member number"
            className="rounded-xl border border-brand-line bg-surface-card px-3 py-2 text-brand-ink outline-none focus:border-brand-gold" />
        </label>
        <div className="mt-4 flex max-h-[32rem] flex-col gap-2 overflow-y-auto">
          {loading ? <p className="p-3 text-sm text-brand-ink/60">Loading members…</p> : members.length === 0 ?
            <p className="p-3 text-sm text-brand-ink/60">No members found.</p> : members.map((member) => {
              const eligible = member.roles.some((item) => ["Supervisor", "President", "Admin"].includes(item));
              return <button key={member.userId} type="button" disabled={!eligible} onClick={() => { setSelectedUserId(member.userId); setNotice(null); }}
                className={`rounded-xl border p-3 text-left transition ${selectedUserId === member.userId ? "border-brand-gold bg-brand-cream/30" : "border-brand-line"} ${eligible ? "hover:border-brand-gold" : "cursor-not-allowed opacity-50"}`}>
                <span className="block font-medium">{memberLabel(member)}</span>
                <span className="mt-1 block text-xs text-brand-ink/60">{member.membershipNumber || "No member number"} · {member.roles.join(", ") || "Member"}</span>
              </button>;
            })}
        </div>
      </section>
      <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
        {!selectedUserId ? <p className="text-sm text-brand-ink/60">Select a society officer to view and assign permissions.</p> : loadingAssignment ?
          <p className="text-sm text-brand-ink/60">Loading permissions…</p> : assignment ? <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="font-heading text-xl font-semibold text-heading">{memberLabel(selectedMember!)}</h2><p className="text-sm text-brand-ink/60">{selectedMember?.roles.join(", ")}</p></div>
              <Button type="button" disabled={saving || !canAssign} onClick={save}>{saving ? "Saving…" : "Save permissions"}</Button>
            </div>
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-status-bad">{error}</p>}
            {notice && <p className="mt-3 text-sm text-brand-green">{notice}</p>}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {assignment.availablePermissions.map((permission) => {
                const checked = selectedKeys.includes(permission.key);
                return <label key={permission.key} className={`rounded-xl border border-brand-line p-3 ${permission.superadminOnly ? "opacity-60" : ""}`}>
                  <span className="flex items-start gap-3"><input type="checkbox" checked={permission.superadminOnly ? false : checked} disabled={permission.superadminOnly || saving} onChange={(event) => toggle(permission.key, event.target.checked)} className="mt-1 accent-brand-green" />
                    <span><span className="block font-medium">{permission.label}{permission.superadminOnly && <span className="ml-2 rounded-full bg-brand-line/30 px-2 py-0.5 text-[10px] uppercase">Superadmin only</span>}</span><span className="mt-1 block text-xs text-brand-ink/60">{permission.description}</span></span></span>
                </label>;
              })}
            </div>
          </> : null}
      </section>
    </div>
  );
}
