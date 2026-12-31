import { apiDelete, apiGet, apiPut, type ApiEnvelope } from "@/lib/api-client";

export interface MemberDeletionSettingsData { societyId: string; enabled: boolean }
export interface MemberArchiveData { societyId: string; memberId: string }

export function getMemberDeletionSettings(societyId: string) {
  return apiGet<ApiEnvelope<MemberDeletionSettingsData>>(`/api/v1/societies/${societyId}/member-deletion-settings`);
}

export function updateMemberDeletionSettings(societyId: string, enabled: boolean) {
  return apiPut<ApiEnvelope<MemberDeletionSettingsData>>(`/api/v1/societies/${societyId}/member-deletion-settings`, { enabled });
}

export function archiveMember(societyId: string, memberId: string) {
  return apiDelete<ApiEnvelope<MemberArchiveData>>(`/api/v1/societies/${societyId}/members/${memberId}`);
}
