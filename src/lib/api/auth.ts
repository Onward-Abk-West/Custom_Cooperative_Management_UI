import { apiGet, apiPost, type ApiEnvelope } from "@/lib/api-client";
import { establishSession, type AuthSessionData } from "@/lib/session";

export interface AccessibleSociety { id: string; name: string; code?: string | null; }

export function listAccessibleSocieties() {
  return apiGet<ApiEnvelope<AccessibleSociety[]>>("/api/v1/auth/societies");
}

export async function switchActiveSociety(societyId: string) {
  const response = await apiPost<ApiEnvelope<AuthSessionData>>(
    `/api/v1/auth/societies/${societyId}/switch`
  );
  if (response.data) await establishSession(response.data);
  return response;
}
