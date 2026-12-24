"use client";

import { MembershipNumber } from "@/components/member/MembershipNumber";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/member/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ApiError } from "@/lib/api-client";
import { IdCardIcon, UserIcon } from "@/components/member/MemberIcons";
import { KeyValueRow, MemberCard } from "@/components/member/MemberCard";
import { MemberPageHeader } from "@/components/member/MemberPageHeader";
import { MemberRecordsViewer } from "@/components/member/MemberRecordsViewer";
import { getMyProfile, type MemberProfileData } from "@/lib/api/members";
import { enrolmentDate } from "@/lib/member-profile";
import { requestPinReset, type PinResetRequestData } from "@/lib/api/pin-reset";
import {
  createProfileUpdateRequest,
  type ProfileUpdateRequestData,
} from "@/lib/api/profile-update-requests";
import { effectiveRole, readSessionInfo } from "@/lib/session";

/**
 * "My Records" (see src/lib/roles.ts's NAV_ITEMS) — a Member's own
 * profile, plus the two self-service actions a Member has instead of
 * a direct edit: requesting a profile change and requesting a PIN
 * reset. GET /api/v1/members/me is Member-role only on the backend;
 * there's no self-service PUT (PUT /api/v1/members/{id} is Developer
 * Superadmin / Supervisor only), so a Member proposes changes via
 * POST /api/v1/members/me/profile-update-requests instead, reviewed by
 * a Supervisor (see (app)/profile-requests/page.tsx) — and requests a PIN
 * reset via POST /api/v1/members/me/pin-reset-requests, reviewed by a
 * Supervisor/President/superadmin (see (app)/pin-resets/page.tsx).
 * Neither has a "list my own requests" endpoint, so each card only
 * ever shows the outcome of its own most recent submission, not a
 * history.
 */
export default function RecordsPage() {
  const [profile, setProfile] = useState<MemberProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const session = readSessionInfo();
  const role = session ? effectiveRole(session) : null;

  useEffect(() => {
    getMyProfile()
      .then((response) => {
        if (!response.success || !response.data) {
          setError(response.message || "Your record could not be loaded.");
          return;
        }
        setProfile(response.data);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message || "Your record could not be loaded." : "Could not reach the server."
        );
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-4 md:grid-cols-2">
      {/* `contents` on phones keeps the pinned header sticking to the page, not to this wrapper. */}
      <div className="contents md:col-span-2 md:block">
        <MemberPageHeader
          title="Profile"
          subtitle="Your membership details"
        />
      </div>

      {loading && <p className="text-sm text-brand-ink/60 md:col-span-2">Loading…</p>}
      {error && (
        <p role="alert" className="text-sm font-semibold text-status-bad md:col-span-2">
          {error}
        </p>
      )}

      {profile && (
        <>
          <section className="flex min-w-0 flex-wrap items-center gap-4 overflow-hidden rounded-3xl bg-brand-green p-4 text-brand-cream shadow-sm md:col-span-2 md:flex-nowrap md:p-6">
            <Avatar pictureUrl={profile.profilePictureUrl} name={profile.name} email={profile.email} size="lg" onDark />
            <div className="min-w-0">
              <p className="truncate text-lg font-bold md:text-2xl">{profile.name || "Member"}</p>
              <p className="truncate text-sm opacity-80">{profile.roles.join(", ") || "Member"}</p>
            </div>
          </section>

          <MemberCard icon={<IdCardIcon className="h-6 w-6" />} title="Membership">
            <dl>
              <KeyValueRow label="Membership number" value={<MembershipNumber value={profile.membershipNumber} fallback="Not recorded" />} />
              <KeyValueRow label="Enrolment date" value={enrolmentDate(profile.joiningMonth, profile.joiningYear)} />
              <KeyValueRow label="Status" value={profile.status || "—"} />
              <KeyValueRow label="Role" value={profile.roles.join(", ") || "—"} />
            </dl>
          </MemberCard>

          <MemberCard icon={<UserIcon className="h-6 w-6" />} title="Contact">
            <dl>
              <KeyValueRow label="Full name" value={profile.name || "—"} />
              <KeyValueRow label="Phone" value={profile.phoneNumber || "—"} />
              <KeyValueRow label="Email" value={profile.email || "—"} />
            </dl>
          </MemberCard>
        </>
      )}

      {profile && role && (
        <section className="md:col-span-2">
          <MemberRecordsViewer
            holder={profile.name || profile.email || "Member"}
            holderPictureUrl={profile.profilePictureUrl}
            role={role}
            societyId={profile.societyId}
            memberId={profile.userId}
          />
        </section>
      )}

      {profile?.roles.every((value) => value === "Member") && (
        <>
          <ProfileUpdateRequestCard />
          <PinResetRequestCard />
        </>
      )}
      {profile?.roles.some((value) => ["Supervisor", "President", "Admin"].includes(value)) && (
        <PinResetRequestCard />
      )}
    </div>
  );
}

function ProfileUpdateRequestCard() {
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProfileUpdateRequestData | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setSubmitting(true);
    try {
      const response = await createProfileUpdateRequest(email, phoneNumber);
      if (!response.success || !response.data) {
        setError(response.message || "Your request could not be submitted.");
        return;
      }
      setResult(response.data);
      setEmail("");
      setPhoneNumber("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message || "Your request could not be submitted." : "Could not reach the server."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-3xl border border-brand-line bg-surface-card p-4">
      <h2 className="font-heading text-base font-bold text-heading">Request a profile change</h2>
      <p className="mt-1 text-sm text-brand-ink/60">
        Propose a new email or phone number. Your society&apos;s Supervisor
        reviews and approves the change before it takes effect.
      </p>

      {result && (
        <div className="mt-4 rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4 text-sm">
          <p className="font-semibold text-brand-ink">Request submitted — {result.status.toLowerCase()}.</p>
          {result.proposedEmail && (
            <p className="mt-1 text-brand-ink/70">Proposed email: {result.proposedEmail}</p>
          )}
          {result.proposedPhoneNumber && (
            <p className="mt-1 text-brand-ink/70">Proposed phone: {result.proposedPhoneNumber}</p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-3">
        <div className="flex-1">
          <Input id="request-email" label="New email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="member@example.com" />
        </div>
        <div className="flex-1">
          <Input id="request-phone" label="New phone number" type="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+234…" />
        </div>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Submitting…" : "Submit request"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </section>
  );
}

function PinResetRequestCard() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PinResetRequestData | null>(null);

  async function handleRequest() {
    setError(null);
    setSubmitting(true);
    try {
      const response = await requestPinReset();
      if (!response.success || !response.data) {
        setError(response.message || "Your PIN reset request could not be submitted.");
        return;
      }
      setResult(response.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message || "Your PIN reset request could not be submitted."
          : "Could not reach the server."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="pin-reset" className="scroll-mt-24 rounded-3xl border border-brand-line bg-surface-card p-4">
      <h2 className="font-heading text-base font-bold text-heading">Request a PIN reset</h2>
      <p className="mt-1 text-sm text-brand-ink/60">
        Your society&apos;s Supervisor, President, or a superadmin approves
        the request, then hands you a one-time reset code to use at{" "}
        <a href="/login" className="font-medium text-brand-gold-dark hover:underline">
          /login
        </a>{" "}
        — enter your email or phone number there and the reset-code prompt comes up
        automatically.
      </p>

      {result && (
        <p className="mt-4 rounded-xl border border-brand-gold/40 bg-brand-gold/10 p-4 text-sm text-brand-ink">
          Request submitted — status: {result.status.toLowerCase()}.
        </p>
      )}

      <Button type="button" onClick={handleRequest} disabled={submitting} className="mt-4">
        {submitting ? "Requesting…" : "Request PIN reset"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-status-bad">
          {error}
        </p>
      )}
    </section>
  );
}
