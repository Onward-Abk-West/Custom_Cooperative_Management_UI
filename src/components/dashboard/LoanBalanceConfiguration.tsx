"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api-client";
import { DEFAULT_LOAN_BALANCE_CATEGORIES, getLoanBalanceSettings, updateLoanBalanceSettings, type LoanBalanceSettingsData } from "@/lib/api/loan-balance-settings";
import type { Role } from "@/lib/roles";

export function LoanBalanceConfiguration({ societyId, role, onSaved }: { societyId: string; role: Role; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  if (!["supervisor", "developer_superadmin", "onward_superadmin"].includes(role)) return null;
  return <><button type="button" className="self-start rounded-full border border-white/40 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => setOpen(true)}>Configure financial calculation</button>{open && <ConfigurationDialog societyId={societyId} onClose={() => setOpen(false)} onSaved={onSaved} />}</>;
}

function ConfigurationDialog({ societyId, onClose, onSaved }: { societyId: string; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [settings, setSettings] = useState<LoanBalanceSettingsData | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [selectedSavings, setSelectedSavings] = useState<string[]>([]);
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => { const element = dialog.current; const previous = document.body.style.overflow; document.body.style.overflow = "hidden"; element?.showModal(); return () => { element?.close(); document.body.style.overflow = previous; }; }, []);
  useEffect(() => {
    let cancelled = false;
    getLoanBalanceSettings(societyId).then((response) => {
      if (cancelled) return;
      if (!response.success || !response.data) throw new Error(response.message || "Could not load loan settings.");
      setSettings(response.data); setSelected(response.data.categories); setSelectedSavings(response.data.savingsCategories ?? response.data.availableSavingsCategories ?? []); setError(null); setConflict(false);
    }).catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Could not reach the server."); });
    return () => { cancelled = true; };
  }, [societyId, revision]);
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!settings || selected.length === 0 || conflict) return;
    setBusy(true); setError(null);
    try {
      const response = await updateLoanBalanceSettings(societyId, selected, settings.version, selectedSavings);
      if (!response.success) throw new Error(response.message || "Could not save loan settings.");
      onSaved(); onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.body as { code?: string } | null)?.code === "LOAN_BALANCE_SETTINGS_CONFLICT") setConflict(true);
      setError(err instanceof Error ? err.message : "Could not reach the server.");
    } finally { setBusy(false); }
  }
  return <dialog ref={dialog} aria-labelledby="financial-calculation-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-brand-line bg-brand-cream p-6 text-brand-ink shadow-2xl backdrop:bg-black/60">
    <form onSubmit={save} className="flex flex-col gap-5"><header className="flex items-start justify-between gap-3"><h2 id="financial-calculation-title" className="font-heading text-xl font-bold text-heading">Configure financial calculation</h2><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Close</Button></header>
      <p className="text-sm text-brand-ink/70">Choose the loan categories used for this society&apos;s outstanding-loan calculations and the savings categories available for transaction entry.</p>
      <p className="rounded-xl bg-brand-gold/10 p-3 text-sm text-brand-ink/80">Active loans count positive balances per member, per selected category. A member owing in Car Loan and Normal Loan counts as two active loans. Multiple records in one category count once.</p>
      {!settings ? <p role="status" className="text-sm text-brand-ink/60">Loading settings…</p> : <fieldset disabled={busy}><legend className="text-sm font-semibold text-heading">Loan categories</legend><div className="mt-3 grid gap-3 sm:grid-cols-2">{settings.availableCategories.map((category) => <label key={category} className="flex items-center gap-3 rounded-xl border border-brand-line p-3 text-sm"><input type="checkbox" className="accent-brand-green" checked={selected.includes(category)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, category] : current.filter((item) => item !== category))} />{category}</label>)}</div><legend className="mt-5 block text-sm font-semibold text-heading">Savings categories available for entry</legend><div className="mt-3 grid gap-3 sm:grid-cols-2">{(settings.availableSavingsCategories ?? []).map((category) => <label key={category} className="flex items-center gap-3 rounded-xl border border-brand-line p-3 text-sm"><input type="checkbox" className="accent-brand-green" checked={selectedSavings.includes(category)} onChange={(event) => setSelectedSavings((current) => event.target.checked ? [...current, category] : current.filter((item) => item !== category))} />{category}</label>)}</div></fieldset>}
      {settings && <p role="status" className={`text-xs ${selected.length && selectedSavings.length ? "text-brand-ink/60" : "text-status-bad"}`}>{selected.length && selectedSavings.length ? `${selected.length} loan and ${selectedSavings.length} savings categories selected.` : "Select at least one loan category and one savings category."}</p>}
      {error && <p role="alert" className="rounded-xl bg-status-bad/10 p-3 text-sm text-status-bad">{error}</p>}
      {(conflict || !settings && error) && <Button type="button" variant="outline" onClick={() => setRevision((value) => value + 1)} disabled={busy}>Reload settings</Button>}
      <footer className="flex flex-wrap gap-2 border-t border-brand-line pt-4"><Button disabled={busy || !settings || !selected.length || !selectedSavings.length || conflict}>{busy ? "Saving…" : "Save category settings"}</Button><Button type="button" variant="outline" disabled={busy || !settings} onClick={() => { setSelected([...DEFAULT_LOAN_BALANCE_CATEGORIES]); setSelectedSavings(["Shares", "Savings", "Car Loan Savings", "B. Loan Savings", "Okada Loan Savings", "Special Savings", "Land Savings"]); }}>Use defaults</Button><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button></footer>
    </form>
  </dialog>;
}
