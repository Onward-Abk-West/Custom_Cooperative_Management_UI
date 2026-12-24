import { apiGet, apiPut, type ApiEnvelope } from "@/lib/api-client";

export interface SocietyPermissionDefinition {
  key: string;
  label: string;
  description: string;
  superadminOnly: boolean;
  assignable: boolean;
  legacy: boolean;
}

export interface SocietyPermissionAssignmentData {
  societyId: string;
  roleName: string;
  availablePermissions: SocietyPermissionDefinition[];
  assignedPermissionKeys: string[];
}

export interface CurrentUserPermissionsData {
  permissionKeys: string[];
}

const path = (societyId: string, roleName: string) =>
  `/api/v1/societies/${societyId}/role-permissions/${encodeURIComponent(roleName)}`;

export function getSocietyRolePermissionAssignment(societyId: string, roleName: string) {
  return apiGet<ApiEnvelope<SocietyPermissionAssignmentData>>(path(societyId, roleName));
}

export function replaceSocietyRolePermissionAssignment(
  societyId: string,
  roleName: string,
  permissionKeys: string[]
) {
  return apiPut<ApiEnvelope<SocietyPermissionAssignmentData>>(path(societyId, roleName), {
    permissionKeys,
  });
}

export function getCurrentUserPermissions(societyId?: string) {
  const query = societyId ? `?societyId=${encodeURIComponent(societyId)}` : "";
  return apiGet<ApiEnvelope<CurrentUserPermissionsData>>(`/api/v1/me/permissions${query}`);
}
