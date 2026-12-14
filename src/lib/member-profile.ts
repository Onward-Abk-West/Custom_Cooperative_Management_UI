import type { MemberProfileData, MemberProfilePatch } from "@/lib/api/members";

export function enrolmentDate(month?: number | null, year?: number | null) {
  if (!month || !year) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export function profileChanges(profile: MemberProfileData, name: string, email: string, phone: string, month: string) {
  const changes: MemberProfilePatch = {};
  if (name.trim() !== (profile.name ?? "")) changes.name = name.trim();
  if ((email.trim() || null) !== (profile.email ?? null)) changes.email = email.trim() || null;
  if ((phone.trim() || null) !== (profile.phoneNumber ?? null)) changes.phoneNumber = phone.trim() || null;
  const [year, value] = month ? month.split("-").map(Number) : [null, null];
  if (value !== (profile.joiningMonth ?? null) || year !== (profile.joiningYear ?? null)) {
    changes.joiningMonth = value; changes.joiningYear = year;
  }
  return changes;
}

export function completeMemberName(name: string) {
  return name.trim().length <= 200 && !/\d/u.test(name) &&
    /^[\p{L}\s'.-]+$/u.test(name) &&
    name.trim().split(/\s+/).filter((part) => /^[\p{L}'-]+$/u.test(part) && part.replace(/['-]/g, "").length >= 2).length >= 2;
}
