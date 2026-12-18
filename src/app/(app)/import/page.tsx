"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ApiError } from "@/lib/api-client";
import {
  assignSocietyCode,
  getSociety,
  SOCIETY_CODE_PATTERN,
  type SocietySummary,
} from "@/lib/api/societies";
import {
  downloadMemberImportErrors,
  previewMemberImport,
  confirmMemberImport,
  revalidateMemberImport,
  type MemberImportRowEdit,
  type MemberImportEditableRow,
  type MemberImportPreviewData,
  MEMBER_IMPORT_WORKBOOK_SPEC,
  type MemberImportResultData,
} from "@/lib/api/member-import";
import { MemberImportPreview, ImportWarnings } from "@/components/member/MemberImportPreview";
import { MemberImportRowEditor, MemberImportRowDialog } from "@/components/member/MemberImportRowEditor";
import { useSessionInfo } from "@/lib/use-session-info";
import { notifySocietyDirectoryChanged } from "@/lib/use-society-directory";
import { useSociety } from "@/lib/society-context";

/**
 * Developer-Superadmin-only, one-time onboarding for a NEW society: give
 * it a code, then (optionally) load its existing member roster and
 * opening balances from a workbook. Afterwards members and financial
 * records are entered by hand from Members / Financial Records.
 * Which society is targeted comes from the sidebar switcher
 * (useSociety()), the same convention as /assign-roles.
 *
 * The two steps are a true sequence, not decoration: the backend refuses
 * an import for a society with no code (409 SOCIETY_CODE_REQUIRED), and a
 * code can be assigned only once.
 *
 * A bad row never fails the whole workbook — it is rejected on its own,
 * so the result is always a summary plus a rejected-rows table (and a
 * downloadable spreadsheet of them), never just a pass/fail toast.
 */
export default function ImportPage() {
  const { societyId } = useSociety();
  const { session, ready } = useSessionInfo();
  const isDeveloperSuperadmin = session?.role === "developer_superadmin";

  if (!ready) {
    return <p className="text-sm text-brand-ink/60">Loading…</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-heading">Import</h1>
        <p className="mt-1 max-w-3xl text-sm text-brand-ink/60">
          One-time setup for a new society: assign its code, then load its existing members and
          opening balances from a spreadsheet. After this, members and their records are added
          manually.
        </p>
      </div>

      {!isDeveloperSuperadmin ? (
        <Notice>Only a Developer Superadmin can import members.</Notice>
      ) : !societyId ? (
        <Notice>Choose a society from the sidebar switcher first.</Notice>
      ) : (
        <SocietySetup key={societyId} societyId={societyId} />
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-brand-line bg-surface-card p-6 text-sm text-brand-ink/60">
      {children}
    </div>
  );
}

/** The API's own message is already specific for most failures; these
 * codes get clearer, next-step wording. */
function describeError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) {
    return "Could not reach the server. Please check your connection and try again.";
  }
  const code =
    typeof err.body === "object" && err.body !== null
      ? (err.body as { code?: unknown }).code
      : undefined;
  switch (code) {
    case "MEMBER_IMPORT_DISABLED":
      return "Member import is closed for this society. A Developer Superadmin must re-enable it from society management.";
    case "SOCIETY_CODE_REQUIRED":
      return "This society has no code yet. Assign it in step 1, then import.";
    case "MEMBER_IMPORT_ALREADY_COMPLETED":
      return "This exact workbook has already been imported for this society. If you corrected rejected rows, upload a new workbook containing only those rows.";
    case "SOCIETY_CODE_ALREADY_ASSIGNED":
      return "This society already has a code, and it cannot be changed.";
    case "SOCIETY_CODE_ALREADY_EXISTS":
      return "Another society already uses this code. Choose a different one.";
    case "MEMBER_IMPORT_ERROR_DETAILS_UNAVAILABLE":
      return "This import rejected rows before detailed error reports existed, so no spreadsheet is available for it.";
    default:
      return err.message || fallback;
  }
}

function SocietySetup({ societyId }: { societyId: string }) {
  const [society, setSociety] = useState<SocietySummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getSociety(societyId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !response.data) {
          setLoadError(response.message || "The society could not be loaded.");
          return;
        }
        setSociety(response.data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(describeError(err, "The society could not be loaded."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [societyId]);

  const handleCodeAssigned = useCallback((code: string) => {
    setSociety((current) => (current ? { ...current, code } : current));
  }, []);

  if (loading) {
    return <Notice>Loading society…</Notice>;
  }
  if (loadError || !society) {
    return (
      <p role="alert" className="text-sm font-semibold text-status-bad">
        {loadError || "The society could not be loaded."}
      </p>
    );
  }

  if (society.memberImportEnabled === false) return <section className="rounded-2xl border border-brand-line bg-surface-card p-6"><h2 className="font-heading text-xl font-bold text-heading">Member import closed</h2><p className="mt-2 text-sm text-brand-ink/70">This society has already completed its member import. A Developer Superadmin can re-enable one further import from the society management page.</p><Link href={`/societies/${societyId}`} className="mt-4 inline-block font-semibold text-brand-gold-dark hover:underline">Manage this society →</Link></section>;
  const hasCode = Boolean(society.code);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-brand-ink/70">
        Setting up <span className="font-semibold text-heading">{society.name}</span>
      </p>

      <div className="flex min-w-0 flex-col gap-6">
        <CodeStep society={society} onAssigned={handleCodeAssigned} />
        <ImportStep societyId={societyId} hasCode={hasCode} />
      </div>
    </div>
  );
}

function StepHeading({ step, title, done }: { step: number; title: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          done
            ? "bg-status-good text-white"
            : "bg-brand-line/60 text-heading"
        }`}
      >
        {done ? "✓" : step}
      </span>
      <h2 className="font-heading text-lg font-bold text-heading">
        <span className="sr-only">Step {step}: </span>
        {title}
      </h2>
    </div>
  );
}

function CodeStep({
  society,
  onAssigned,
}: {
  society: SocietySummary;
  onAssigned: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justAssigned, setJustAssigned] = useState(false);

  // SocietySetup is keyed by societyId, so a switch resets this form.

  const assigned = society.code ?? null;
  const valid = SOCIETY_CODE_PATTERN.test(code);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      setError("Use 2 to 10 letters or digits, with no spaces or symbols.");
      return;
    }
    if (!confirmed) {
      setError("Confirm that you understand the code cannot be changed.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const response = await assignSocietyCode(society.id, code);
      if (!response.success || !response.data) {
        setError(response.message || "The code could not be assigned.");
        return;
      }
      setJustAssigned(true);
      onAssigned(response.data.code);
    } catch (err) {
      setError(describeError(err, "The code could not be assigned."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <StepHeading step={1} title="Society code" done={Boolean(assigned)} />

      {assigned ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="inline-flex w-fit items-center rounded-full border border-brand-line bg-brand-line/25 px-4 py-2 font-mono text-base font-bold tracking-wider text-heading">
            {assigned}
          </p>
          <p role={justAssigned ? "status" : undefined} className="text-sm text-brand-ink/70">
            {justAssigned ? "Code assigned. " : ""}
            Membership numbers for this society start with this code, and it cannot be changed.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
          <p className="text-sm text-brand-ink/60">
            A short prefix for this society&apos;s membership numbers. Members cannot be imported
            until it is set.
          </p>
          <Input
            id="society-code"
            label="Code (2–10 letters or digits)"
            value={code}
            maxLength={10}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. ABW"
            onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase())}
            className="font-mono uppercase tracking-wider"
          />
          <label className="flex items-start gap-3 text-sm text-brand-ink/80">
            <input
              id="society-code-confirm"
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-green"
            />
            <span>I understand the code can be set only once and cannot be changed afterwards.</span>
          </label>
          {error && (
            <p role="alert" className="text-sm font-semibold text-status-bad">
              {error}
            </p>
          )}
          <Button type="submit" disabled={submitting || !valid || !confirmed} className="self-start">
            {submitting ? "Assigning…" : "Assign code"}
          </Button>
        </form>
      )}
    </section>
  );
}

function ImportStep({ societyId, hasCode }: { societyId: string; hasCode: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [transactionDate, setTransactionDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MemberImportResultData | null>(null);
  const [preview, setPreview] = useState<MemberImportPreviewData | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [editingRow, setEditingRow] = useState<MemberImportEditableRow | null>(null);
  const editing = editingRow !== null;
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!preview) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [preview]);
  const expired = preview ? now >= Date.parse(preview.confirmationExpiresAtUtc) : false;

  // SocietySetup is keyed by societyId, including the file and confirmation state.

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose the .xlsx workbook to import.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("The workbook must be an .xlsx file.");
      return;
    }
    if (!transactionDate) {
      setError("Choose the date these opening balances are dated as of.");
      return;
    }
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      setPreview(null); setAcknowledged(false); setEditingRow(null); setNotice(null);
      const response = await previewMemberImport(societyId, file, transactionDate);
      if (!response.success || !response.data) {
        setError(response.message || "The import could not be completed.");
        return;
      }
      setPreview(response.data); setNow(Date.now());
    } catch (err) {
      setError(describeError(err, "The import could not be completed."));
    } finally {
      setSubmitting(false);
    }
  }

  async function saveRow(row: MemberImportRowEdit) {
    if (!preview || expired || submitting) throw new Error("This preview is unavailable or expired. Preview the workbook again.");
    setSubmitting(true); setError(null); setAcknowledged(false); setNotice(null);
    try {
      const response = await revalidateMemberImport(societyId, preview.previewId, preview.confirmationToken, [row]);
      if (!response.success || !response.data) throw new Error(response.message || "Could not revalidate this row.");
      setPreview(response.data); setNow(Date.now()); setEditingRow(null);
      setNotice(`Row ${row.rowNumber} saved. All rows, warnings and totals have been revalidated. Review the refreshed summary before confirming.`);
    } catch (err) {
      const code = err instanceof ApiError ? (err.body as { code?: string } | null)?.code : undefined;
      if (code === "MEMBER_IMPORT_CONFIRMATION_REJECTED" || code === "MEMBER_IMPORT_ALREADY_COMPLETED" || code === "MEMBER_IMPORT_DISABLED") {
        setError(describeError(err, "This preview is no longer available.")); setPreview(null); setEditingRow(null);
      }
      throw err;
    } finally { setSubmitting(false); }
  }

  function openEditor(rowNumber: number) {
    if (expired || submitting) return;
    const row = preview?.editableRows?.find((item) => item.rowNumber === rowNumber);
    if (!row) { setError("This row cannot be edited in the current preview. Preview the workbook again."); return; }
    setAcknowledged(false); setEditingRow(row);
  }

  async function handleConfirm() {
    if (!preview || expired || editing || !acknowledged || submitting || !preview.validRecords.length) return;
    setSubmitting(true); setError(null);
    try {
      const response = await confirmMemberImport(societyId, preview.previewId, preview.confirmationToken);
      if (!response.success || !response.data) throw new Error(response.message || "The import could not be confirmed.");
      setResult(response.data); setPreview(null); setAcknowledged(false); notifySocietyDirectoryChanged(societyId);
    } catch (err) {
      setError(describeError(err, "The import could not be confirmed."));
      const code = err instanceof ApiError ? (err.body as { code?: string } | null)?.code : undefined;
      if (code === "MEMBER_IMPORT_CONFIRMATION_REJECTED" || code === "MEMBER_IMPORT_ALREADY_COMPLETED" || code === "MEMBER_IMPORT_DISABLED") setPreview(null);
    } finally { setSubmitting(false); }
  }

  return (
    <div className="flex flex-col gap-6">
      <section
        className={`rounded-2xl border border-brand-line bg-surface-card p-5 ${
          hasCode ? "" : "opacity-70"
        }`}
      >
        <StepHeading step={2} title="Upload and preview members" done={Boolean(result)} />
        <p className="mt-2 text-sm text-brand-ink/60">
          Preview members and opening balances before confirming. Invalid rows are rejected, while
          warnings can be accepted. Blank balance cells create zero-value opening records.
          The same workbook can be imported successfully only once per society.
        </p>

        {!hasCode && (
          <p className="mt-3 rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-4 py-3 text-sm text-brand-ink">
            Assign the society code in step 1 to unlock this step.
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="import-file" className="mb-1 block text-sm font-semibold text-heading">
              Workbook (.xlsx)
            </label>
            <input
              id="import-file"
              name="file"
              type="file"
              accept=".xlsx"
              disabled={!hasCode || submitting}
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setResult(null); setAcknowledged(false); }}
              className="block w-full rounded-full border border-brand-line bg-brand-line/25 px-5 py-3 text-sm text-brand-ink outline-none file:mr-4 file:rounded-full file:border-0 file:bg-brand-green file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-cream focus:border-brand-gold focus:bg-brand-cream focus:ring-2 focus:ring-brand-gold/30 disabled:opacity-60"
            />
          </div>

          <Input
            id="import-transaction-date"
            name="transactionDate"
            type="date"
            label="Opening-balance date"
            required
            disabled={!hasCode || submitting}
            value={transactionDate}
            onChange={(e) => { setTransactionDate(e.target.value); setPreview(null); setResult(null); setAcknowledged(false); }}
          />

          {error && (
            <p role="alert" className="whitespace-pre-line text-sm font-semibold text-status-bad">
              {error}
            </p>
          )}

          <Button type="submit" disabled={!hasCode || submitting} className="self-start">
            {submitting ? "Preparing…" : "Preview workbook"}
          </Button>
        </form>

        <WorkbookRequirements />
      </section>

      {preview && <>
        {notice && <p role="status" className="rounded-xl bg-brand-green/10 p-4 text-sm text-brand-green">{notice}</p>}
        <MemberImportRowEditor key={preview.confirmationToken} preview={preview} disabled={expired || submitting} onEdit={openEditor} />
        <MemberImportPreview key={preview.previewId} preview={preview} />
        <ImportResult societyId={societyId} result={preview.summary} previewOnly onEditRow={openEditor} canEditRow={(rowNumber) => Boolean(preview.editableRows?.some((row) => row.rowNumber === rowNumber))} editingDisabled={expired || submitting} />
        {editingRow && <MemberImportRowDialog key={`${preview.confirmationToken}-${editingRow.rowNumber}`} row={editingRow} preview={preview} onClose={() => setEditingRow(null)} onSave={saveRow} />}
        <section className="rounded-2xl border border-brand-gold/40 bg-surface-card p-5">
          <StepHeading step={3} title="Confirm import" />
          <p className="mt-2 text-sm text-brand-ink/65">Preview expires {new Date(preview.confirmationExpiresAtUtc).toLocaleString()}.</p>
          {expired ? <p role="alert" className="mt-3 text-sm font-semibold text-status-bad">This preview has expired. Preview the workbook again before importing.</p> :
            <label className="mt-4 flex items-start gap-3 text-sm text-brand-ink"><input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} disabled={submitting || editing} className="mt-1 accent-brand-green" />I have checked the members, balances and warnings and want to import the valid records.</label>}
          {editing && <p className="mt-2 text-xs text-brand-ink/60">Finish editing or cancel the row before confirming.</p>}
          <Button type="button" className="mt-4" onClick={() => void handleConfirm()} disabled={expired || editing || !acknowledged || submitting || preview.validRecords.length === 0}>{submitting ? "Processing…" : "Confirm and import"}</Button>
        </section>
      </>}
      {result && <ImportResult societyId={societyId} result={result} />}
    </div>
  );
}

function WorkbookRequirements() {
  const spec = MEMBER_IMPORT_WORKBOOK_SPEC;
  return (
    <details className="mt-5 rounded-xl border border-brand-line bg-brand-line/10 px-4 py-3 text-sm text-brand-ink/80">
      <summary className="cursor-pointer font-semibold text-heading">Workbook requirements</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p>
          The file must contain exactly one worksheet named <strong>{spec.sheetName}</strong>, with
          column headers on row {spec.headerRow} and member data from row {spec.firstDataRow}.
          Use the required columns below. Optional columns are EMAIL ADDRESS, PHONE NUMBERS and ENROLMENT DATE (month/year), for up to {spec.maximumColumnCount} columns total. Each header must appear once.
        </p>
        <div>
          <p className="font-semibold text-heading">Identity columns</p>
          <p className="mt-1 font-mono text-xs">{spec.identityColumns.join("  ·  ")}</p>
        </div>
        <div>
          <p className="font-semibold text-heading">Balance columns (all required)</p>
          <p className="mt-1 font-mono text-xs leading-relaxed">
            {spec.financialColumns.join("  ·  ")}
          </p>
          <p className="mt-1 text-xs text-brand-ink/60">&ldquo;HOUSE HOLD&rdquo; is accepted for Household. Legacy EMAIL, PHONE NO and MONTH &amp; YEAR JOINED headers are also accepted.</p>
          <p className="mt-1 text-xs text-brand-ink/60">
            Optional contact and enrolment columns: {spec.optionalColumns.join("  · ")}
          </p>
        </div>
      </div>
    </details>
  );
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ImportResult({
  societyId,
  result,
  previewOnly = false,
  onEditRow,
  canEditRow,
  editingDisabled = false,
}: {
  societyId: string;
  result: MemberImportResultData;
  previewOnly?: boolean;
  onEditRow?: (rowNumber: number) => void;
  canEditRow?: (rowNumber: number) => boolean;
  editingDisabled?: boolean;
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDownload() {
    setDownloadError(null);
    setDownloading(true);
    try {
      const file = await downloadMemberImportErrors(societyId, result.importId);
      if (!file) {
        setDownloadError("This import has no rejected rows to report.");
        return;
      }
      saveBlob(file.blob, file.fileName ?? `member-import-errors-${result.importId.slice(0, 8)}.xlsx`);
    } catch (err) {
      setDownloadError(describeError(err, "The error report could not be downloaded."));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section aria-live="polite" className="rounded-2xl border border-brand-line bg-surface-card p-5">
      <h2 className="font-heading text-lg font-bold text-heading">{previewOnly ? "Preview summary" : "Import complete"}</h2>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
        <SummaryStat label="Total rows" value={result.totalRows} />
        <SummaryStat label={previewOnly ? "Valid rows" : "Imported"} value={result.importedRows} />
        <SummaryStat label="Rejected" value={result.rejectedRows} tone={result.rejectedRows > 0 ? "bad" : undefined} />
        <SummaryStat label={previewOnly ? "Members to create" : "Members created"} value={result.membersCreated} />
        <SummaryStat label="Financial records" value={result.financialRecordsCreated} />
      </dl>

      <ImportWarnings warnings={result.rowWarnings ?? []} onEditRow={previewOnly ? onEditRow : undefined} canEditRow={canEditRow} editingDisabled={editingDisabled} />
      {result.rejectedRows === 0 ? (
        <p className="mt-5 text-sm text-brand-ink/70">
          {previewOnly ? result.rowWarnings?.length ? "All rows are eligible for import, but some have warnings. Edit and revalidate the affected rows, or review the warnings before confirming." : "Every row passed validation. Confirm below to import the valid records." : "Every row was imported. Review the member profiles and financial records next."}
        </p>
      ) : (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-heading">
              Rejected rows ({result.rowErrors.length})
            </h3>
            {!previewOnly && <Button
              type="button"
              variant="outline"
              onClick={handleDownload}
              disabled={downloading}
              className="py-2"
            >
              {downloading ? "Preparing…" : "Download error report (.xlsx)"}
            </Button>}
          </div>
          {downloadError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
              {downloadError}
            </p>
          )}
          <p className="mt-2 text-sm text-brand-ink/60">
            {previewOnly ? "Use Edit workbook rows above to fix rejected rows and revalidate, or confirm only the valid rows." : "To fix rejected rows, put only those corrected rows into a new workbook and preview it again. Do not reimport members that were already created."}
          </p>
          <div className="mt-3">
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Row</TableHeaderCell>
                  <TableHeaderCell>S/N</TableHeaderCell>
                  <TableHeaderCell>Member</TableHeaderCell>
                  <TableHeaderCell>Membership no.</TableHeaderCell>
                  <TableHeaderCell>Field errors</TableHeaderCell>
                  <TableHeaderCell>Other reasons</TableHeaderCell>
                  {previewOnly && onEditRow && <TableHeaderCell>Action</TableHeaderCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {result.rowErrors.map((rowError) => (
                  <TableRow key={rowError.rowNumber}>
                    <TableCell className="tabular-nums">{rowError.rowNumber}</TableCell>
                    <TableCell>{rowError.serialNumber || "—"}</TableCell>
                    <TableCell>
                      {rowError.memberName || "—"}
                    </TableCell>
                    <TableCell><MembershipNumber value={rowError.membershipNumber} template /></TableCell>
                    <TableCell>
                      {rowError.errors?.length ? (
                        <ul className="list-inside list-disc">
                          {rowError.errors.map((error, i) => (
                            <li key={`${error.field}-${i}`}>
                              <span className="font-semibold">{error.field}:</span> {error.message}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      {rowError.reasons.length ? (
                        <ul className="list-inside list-disc">
                          {rowError.reasons.map((reason, i) => (
                            <li key={i}>{reason}</li>
                          ))}
                        </ul>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    {previewOnly && onEditRow && <TableCell><Button type="button" variant="outline" aria-label={`Edit rejected row ${rowError.rowNumber}`} disabled={editingDisabled || canEditRow?.(rowError.rowNumber) === false} title={canEditRow?.(rowError.rowNumber) === false ? "Preview the workbook again to enable editing." : "Edit this row, then save and revalidate."} onClick={() => onEditRow(rowError.rowNumber)}>Edit and revalidate</Button></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </section>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "bad";
}) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-heading">{label}</dt>
      <dd
        className={`mt-1 text-2xl font-bold tabular-nums ${
          tone === "bad" ? "text-status-bad" : "text-brand-ink"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
