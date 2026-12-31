"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/member/Avatar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import {
  ChevronRightIcon,
  DownloadIcon,
  IdCardIcon,
  KeyIcon,
  LogoutIcon,
  PaletteIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/member/MemberIcons";
import { MemberCard } from "@/components/member/MemberCard";
import { MemberProfileEditor } from "@/components/member/MemberProfileEditor";
import { MemberPageHeader } from "@/components/member/MemberPageHeader";
import { getMyProfile } from "@/lib/api/members";
import { removeProfilePicture } from "@/lib/api/profile-picture";
import { ProfilePhotoPicker } from "@/components/member/ProfilePhotoPicker";
import { effectiveRole, logout, readSessionInfo } from "@/lib/session";
import { LoanBalanceConfiguration } from "@/components/dashboard/LoanBalanceConfiguration";
import { useSociety } from "@/lib/society-context";
import { isSuperadmin, type Role } from "@/lib/roles";
import { useSocietyPermissions } from "@/lib/use-society-permissions";
import { getMemberDeletionSettings, updateMemberDeletionSettings } from "@/lib/api/member-deletion";
import { ApiError } from "@/lib/api-client";

/** One tappable / informational row inside a settings card. */
function SettingsRow({
  icon,
  title,
  subtitle,
  href,
  right,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  href?: string;
  right?: React.ReactNode;
}) {
  const inner = (
    <>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-green/15 text-brand-green">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-brand-ink">{title}</span>
        {subtitle ? <span className="block text-xs text-brand-ink/60">{subtitle}</span> : null}
      </span>
      {right ?? (href ? <ChevronRightIcon className="h-5 w-5 shrink-0 text-brand-ink/40" /> : null)}
    </>
  );
  const cls = "flex items-center gap-3 border-t border-brand-line/70 py-3 first:border-t-0";
  return href ? (
    <Link href={href} className={`${cls} transition hover:opacity-80`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export default function SettingsPage() {
  const session = readSessionInfo();
  const role = session ? effectiveRole(session) : null;
  const { societyId } = useSociety();
  const [name, setName] = useState<string | null>(null);
  const [contact, setContact] = useState<string | null>(null);
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    // Immediate placeholder from the session cookie, replaced by the
    // real profile once it loads.
    const info = readSessionInfo();
    if (info) setContact(info.displayName);
    let cancelled = false;
    getMyProfile()
      .then((response) => {
        if (cancelled || !response.success || !response.data) return;
        setName(response.data.name);
        setContact(response.data.email || response.data.phoneNumber);
        setPictureUrl(response.data.profilePictureUrl);
      })
      .catch(() => {
        // Keep the placeholder — Settings still works without the profile.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRemovePhoto() {
    if (removingPhoto) return;
    setPhotoError(null);
    setRemovingPhoto(true);
    try {
      const response = await removeProfilePicture();
      if (response.success) setPictureUrl(null);
      else setPhotoError(response.message || "Your photo could not be removed.");
    } catch {
      setPhotoError("Your photo could not be removed. Please try again.");
    } finally {
      setRemovingPhoto(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await logout();
  }

  if (role && role !== "member") return <StaffSettings role={role} societyId={isSuperadmin(role) ? societyId : session?.societyId ?? ""} />;

  return (
    <div className="grid w-full min-w-0 items-start gap-4 md:grid-cols-2">
      {/* `contents` on phones keeps the pinned header sticking to the page, not to this wrapper. */}
      <div className="contents md:col-span-2 md:block">
        <MemberPageHeader title="Settings" subtitle="Your account and this device" />
      </div>

      <Link
        href="/records"
        className="flex min-w-0 flex-wrap items-center gap-3 overflow-hidden rounded-3xl bg-brand-green p-4 text-brand-cream shadow-sm transition hover:opacity-95 md:col-span-2 md:flex-nowrap md:p-6"
      >
        <Avatar pictureUrl={pictureUrl} name={name} email={contact} size="lg" onDark />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold">{name || "Your profile"}</span>
          <span className="block truncate text-sm opacity-80">{contact || "Member"}</span>
        </span>
        <ChevronRightIcon className="h-5 w-5 shrink-0" />
      </Link>

      <MemberCard icon={<UserIcon className="h-6 w-6" />} title="Account">
        <SettingsRow
          icon={<UserIcon className="h-6 w-6" />}
          title="Profile photo"
          subtitle={pictureUrl ? "Change or remove your passport photo" : "Add your passport photo"}
          right={
            <button
              type="button"
              onClick={() => {
                setPhotoError(null);
                setEditingPhoto((open) => !open);
              }}
              className="shrink-0 rounded-full border border-brand-line px-3 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand-line/25"
            >
              {editingPhoto ? "Close" : pictureUrl ? "Change" : "Add"}
            </button>
          }
        />
        {editingPhoto ? (
          <div className="border-t border-brand-line/70 py-4">
            <ProfilePhotoPicker
              onUploaded={(url) => {
                setPictureUrl(url);
                setEditingPhoto(false);
              }}
            />
            {pictureUrl ? (
              <button
                type="button"
                onClick={handleRemovePhoto}
                disabled={removingPhoto}
                className="mt-3 w-full text-center text-xs font-semibold text-status-bad hover:underline disabled:opacity-60"
              >
                {removingPhoto ? "Removing…" : "Remove current photo"}
              </button>
            ) : null}
            {photoError ? (
              <p role="alert" className="mt-2 text-center text-sm font-semibold text-status-bad">
                {photoError}
              </p>
            ) : null}
          </div>
        ) : null}
        <SettingsRow
          icon={<IdCardIcon className="h-6 w-6" />}
          title="Profile information"
          subtitle="Membership, contact and identity details"
          href="/records"
        />
      </MemberCard>

      <MemberCard icon={<ShieldIcon className="h-6 w-6" />} title="Security" subtitle="Protects your account">
        <SettingsRow
          icon={<KeyIcon className="h-6 w-6" />}
          title="Request a PIN reset"
          subtitle="Your Supervisor or President approves it"
          href="/records#pin-reset"
        />
      </MemberCard>

      <MemberCard icon={<PaletteIcon className="h-6 w-6" />} title="Appearance">
        <SettingsRow
          icon={<PaletteIcon className="h-6 w-6" />}
          title="Theme"
          subtitle="Switch between sun and night"
          right={<ThemeToggle />}
        />
      </MemberCard>

      {/* Renders only where installing is possible (Android Chrome, or the iPhone how-to). */}
      <InstallPrompt
        popoverAlign="right"
        renderRow={(control) => (
          <MemberCard icon={<DownloadIcon className="h-6 w-6" />} title="This device">
            <SettingsRow
              icon={<DownloadIcon className="h-6 w-6" />}
              title="Install the app"
              subtitle="Add Onward to your Home Screen"
              right={control}
            />
          </MemberCard>
        )}
      />

      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-status-bad/40 py-3.5 text-sm font-semibold text-status-bad transition hover:bg-status-bad/10 disabled:opacity-60 md:col-span-2 md:justify-self-end md:w-auto md:px-10"
      >
        <LogoutIcon className="h-5 w-5" />
        {loggingOut ? "Logging out…" : "Log out"}
      </button>
    </div>
  );
}

function StaffSettings({ role, societyId }: { role: Role; societyId: string }) {
  const permissions = useSocietyPermissions(societyId, Boolean(societyId));
  const canConfigure = isSuperadmin(role) || permissions.hasPermission("financial.categories.configure");
  const canEditOwnProfile = role === "supervisor" || role === "president" || role === "admin";
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof getMyProfile>>["data"]>(null);

  useEffect(() => {
    if (!canEditOwnProfile) return;
    let cancelled = false;
    getMyProfile().then((response) => {
      if (!cancelled && response.success && response.data) setProfile(response.data);
    }).catch(() => { /* The access-scope card remains available if profile loading fails. */ });
    return () => { cancelled = true; };
  }, [canEditOwnProfile]);

  return (
    <div className="grid w-full min-w-0 items-start gap-4">
      <MemberPageHeader title="Settings" subtitle="Society configuration and access" />
      {canEditOwnProfile && (profile ? (
        <MemberProfileEditor profile={profile} role={role} isSelf onChanged={setProfile} />
      ) : (
        <MemberCard icon={<UserIcon className="h-6 w-6" />} title="My profile">
          <p className="border-t border-brand-line/70 pt-3 text-sm text-brand-ink/60">Loading your profile…</p>
        </MemberCard>
      ))}
      {canConfigure ? (
        <MemberCard icon={<ShieldIcon className="h-6 w-6" />} title="Financial categories" subtitle="Configure which loan categories are used for this society’s loan balances">
          {societyId ? (
            <div className="border-t border-brand-line/70 pt-4">
              <p className="mb-3 text-sm text-brand-ink/70">{role === "supervisor" ? "You can configure only your assigned society." : "Choose a society from the sidebar before configuring its categories."}</p>
              <LoanBalanceConfiguration societyId={societyId} role={role} onSaved={() => undefined} />
            </div>
          ) : (
            <p className="border-t border-brand-line/70 pt-4 text-sm text-brand-ink/60">Select a society from the sidebar to continue.</p>
          )}
        </MemberCard>
      ) : null}
      {isSuperadmin(role) && societyId ? <MemberDeletionSetting societyId={societyId} /> : null}
      <MemberCard icon={<ShieldIcon className="h-6 w-6" />} title="Access scope">
        <p className="border-t border-brand-line/70 pt-3 text-sm text-brand-ink/70">Your access is limited to the society assigned to your account. Members can only view their own information.</p>
      </MemberCard>
    </div>
  );
}

function MemberDeletionSetting({ societyId }: { societyId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getMemberDeletionSettings(societyId).then((response) => {
      if (response.success && response.data) setEnabled(response.data.enabled);
      else setError(response.message || "Could not load member deletion settings.");
    }).catch(() => setError("Could not load member deletion settings.")).finally(() => setBusy(false));
  }, [societyId]);
  async function toggle() {
    setBusy(true); setError(null);
    try {
      const response = await updateMemberDeletionSettings(societyId, !enabled);
      if (!response.success || !response.data) { setError(response.message || "Could not save the setting."); return; }
      setEnabled(response.data.enabled);
    } catch (error) {
      setError(error instanceof ApiError
        ? `Could not save the setting (${error.status}): ${error.message}`
        : "Could not save the setting.");
    } finally { setBusy(false); }
  }
  return <MemberCard icon={<ShieldIcon className="h-6 w-6" />} title="Member deletion" subtitle="Superadmin-only society control">
    <div className="flex items-center justify-between gap-4 border-t border-brand-line/70 pt-4">
      <p className="text-sm text-brand-ink/70">When enabled, a role with the explicit <code className="text-xs">members.delete</code> permission can archive members in this society. Superadmins can always archive.</p>
      <button type="button" role="switch" aria-checked={enabled} disabled={busy} onClick={toggle} className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? "bg-brand-green" : "bg-brand-line"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${enabled ? "left-6" : "left-1"}`} /></button>
    </div>
    <p className="mt-2 text-xs text-brand-ink/60">{busy ? "Loading…" : enabled ? "Enabled for explicitly assigned roles." : "Disabled for society-scoped roles."}</p>
    {error ? <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">{error}</p> : null}
  </MemberCard>;
}
