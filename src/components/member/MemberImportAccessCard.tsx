"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { enableMemberImport } from "@/lib/api/societies";
import { useSessionInfo } from "@/lib/use-session-info";
import { useSociety } from "@/lib/society-context";
import { notifySocietyDirectoryChanged } from "@/lib/use-society-directory";
import { confirmAction } from "@/lib/feedback";

export function MemberImportAccessCard({ societyId, enabled, onEnabled }: { societyId: string; enabled: boolean; onEnabled: () => void }) {
  const { session } = useSessionInfo(); const { setSocietyId } = useSociety();
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  if (session?.role !== "developer_superadmin") return null;
  async function enable() {
    if (!await confirmAction("Re-enable member import?", "This permits one further successful member import for this society. It will close automatically afterwards.", "Enable import")) return;
    setBusy(true); setError(null);
    try {
      const response = await enableMemberImport(societyId);
      if (!response.success) throw new Error(response.message || "Could not enable member import.");
      onEnabled(); notifySocietyDirectoryChanged(societyId);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reach the server."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-brand-line bg-surface-card p-5"><h2 className="font-heading text-lg font-bold text-heading">Member import access</h2>
    <p className="mt-2 text-sm text-brand-ink/70">{enabled ? "Member import is enabled. It closes automatically after the next successful import." : "Member import is closed. Only a Developer Superadmin can enable another import."}</p>
    {enabled ? <Link href="/import" onClick={() => setSocietyId(societyId)} className="mt-4 inline-block font-semibold text-brand-gold-dark hover:underline">Open member import →</Link> : <Button type="button" className="mt-4" disabled={busy} onClick={() => void enable()}>{busy ? "Enabling…" : "Re-enable member import"}</Button>}
    {error && <p role="alert" className="mt-3 text-sm text-status-bad">{error}</p>}
  </section>;
}
