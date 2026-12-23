import { apiGet, apiPut, type ApiEnvelope } from "@/lib/api-client";

export interface SocietyPermissionDefinition {
  key: string;
  label: string;
  description: string;
  superadminOnly: boolean;
}

export interface SocietyPermissionAssignmentData {
  societyId: string;
  userId: string;
  availablePermissions: SocietyPermissionDefinition[];
  assignedPermissionKeys: string[];
}

const path = (societyId: string, userId: string) =>
  `/api/v1/societies/${societyId}/permissions/${userId}`;

export function getSocietyPermissionAssignment(societyId: string, userId: string) {
  return apiGet<ApiEnvelope<SocietyPermissionAssignmentData>>(path(societyId, userId));
}

export function replaceSocietyPermissionAssignment(
  societyId: string,
  userId: string,
  permissionKeys: string[]
) {
  return apiPut<ApiEnvelope<SocietyPermissionAssignmentData>>(path(societyId, userId), {
    permissionKeys,
  });
}
