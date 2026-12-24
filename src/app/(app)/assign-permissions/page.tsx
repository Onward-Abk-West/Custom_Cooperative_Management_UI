"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { getSocietyRolePermissionAssignment, replaceSocietyRolePermissionAssignment, type SocietyPermissionAssignmentData } from "@/lib/api/permissions";
import { readSessionInfo } from "@/lib/session";
import { useSociety } from "@/lib/society-context";
import { isSuperadmin, type Role } from "@/lib/roles";
import { useSocietyPermissions } from "@/lib/use-society-permissions";
import { Button } from "@/components/ui/Button";

const ASSIGNABLE_ROLES = ["Supervisor", "President", "Admin"] as const;

export default function AssignPermissionsPage() {
  const { societyId: switchedSocietyId } = useSociety();
  const [role, setRole] = useState<Role | null>(null);
  const [ownSocietyId, setOwnSocietyId] = useState("");

  useEffect(() => {
    const session = readSessionInfo();
    setRole(session?.role ?? null);
    setOwnSocietyId(session?.societyId ?? "");
  }, []);

  const societyId = role && isSuperadmin(role) ? switchedSocietyId : ownSocietyId;
  const permissions = useSocietyPermissions(societyId, Boolean(role && societyId));

  if (!role) return <p className="text-sm text-brand-ink/60">Loading…</p>;
  if (!isSuperadmin(role) && !permissions.hasPermission("roles.assign")) {
    return <p className="text-sm text-brand-ink/60">You do not have permission to assign role permissions.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading">Assign Role Permissions</h1>
        <p className="mt-1 max-w-3xl text-sm text-brand-ink/60">
          Configure what each role can do in this society. These settings belong to the society,
          so the same role can have different permissions in another society.
        </p>
      </div>
      {!societyId ? (
        <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">Choose a society from the sidebar switcher to manage its role permissions.</div>
      ) : <RolePermissionPanel societyId={societyId} />}
    </div>
  );
}

function RolePermissionPanel({ societyId }: { societyId: string }) {
  const [selectedRole, setSelectedRole] = useState<string>(ASSIGNABLE_ROLES[0]);
  const [assignment, setAssignment] = useState<SocietyPermissionAssignmentData | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null); setNotice(null);
    getSocietyRolePermissionAssignment(societyId, selectedRole)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) setError(response.message || "Role permissions could not be loaded.");
        else { setAssignment(response.data); setSelectedKeys(response.data.assignedPermissionKeys); }
      })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not reach the server."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [societyId, selectedRole]);

  function toggle(key: string, checked: boolean) {
    setSelectedKeys((current) => checked ? [...current, key] : current.filter((item) => item !== key));
  }

  async function save() {
    setSaving(true); setError(null); setNotice(null);
    try {
      const response = await replaceSocietyRolePermissionAssignment(societyId, selectedRole, selectedKeys);
      if (!response.success || !response.data) { setError(response.message || "Role permissions could not be saved."); return; }
      setAssignment(response.data); setSelectedKeys(response.data.assignedPermissionKeys); setNotice(`${selectedRole} permissions saved for this society.`);
    } catch (err) { setError(err instanceof ApiError ? err.message : "Could not reach the server."); }
    finally { setSaving(false); }
  }

  return (
    <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <div className="flex flex-wrap gap-2 border-b border-brand-line pb-4">
        {ASSIGNABLE_ROLES.map((role) => <button key={role} type="button" onClick={() => setSelectedRole(role)} className={`rounded-full px-4 py-2 text-sm font-semibold ${selectedRole === role ? "bg-brand-green text-white" : "border border-brand-line text-brand-ink/70 hover:border-brand-green"}`}>{role}</button>)}
      </div>
      {loading ? <p className="mt-5 text-sm text-brand-ink/60">Loading {selectedRole} permissions…</p> : assignment ? <>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-heading text-xl font-semibold text-heading">{selectedRole} permissions</h2><p className="text-sm text-brand-ink/60">These permissions apply to every person holding this role in the selected society.</p></div><Button type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save permissions"}</Button></div>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-status-bad">{error}</p>}{notice && <p className="mt-3 text-sm text-brand-green">{notice}</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">{assignment.availablePermissions.map((permission) => { const checked = selectedKeys.includes(permission.key); const locked = permission.superadminOnly || !permission.assignable; return <label key={permission.key} className={`rounded-xl border border-brand-line p-3 ${locked ? "opacity-60" : ""}`}><span className="flex items-start gap-3"><input type="checkbox" checked={locked ? false : checked} disabled={locked || saving} onChange={(event) => toggle(permission.key, event.target.checked)} className="mt-1 accent-brand-green" /><span><span className="block font-medium">{permission.label}{permission.superadminOnly && <span className="ml-2 rounded-full bg-brand-line/30 px-2 py-0.5 text-[10px] uppercase">System only</span>}{!permission.assignable && !permission.superadminOnly && <span className="ml-2 rounded-full bg-brand-line/30 px-2 py-0.5 text-[10px] uppercase">Not assignable</span>}</span><span className="mt-1 block text-xs text-brand-ink/60">{permission.description}</span></span></span></label>; })}</div>
      </> : null}
    </section>
  );
}
