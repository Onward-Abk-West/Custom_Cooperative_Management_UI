import { apiGet, type ApiEnvelope } from "@/lib/api-client";

export interface AuditTrailEntry {
  id: string;
  actorUserId: string;
  actorName: string | null;
  actorRole: string;
  societyId: string | null;
  societyName: string | null;
  action: string;
  affectedEntityType: string;
  affectedEntityId: string;
  affectedEntityName: string | null;
  previousValues: Record<string, string | null> | null;
  newValues: Record<string, string | null> | null;
  occurredAtUtc: string;
  owningService: string | null;
  memberId: string | null;
  memberName: string | null;
}

export interface AuditTrailServiceOption {
  key: string;
  name: string;
}

export interface AuditTrailPage {
  items: AuditTrailEntry[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AuditTrailFilters {
  societyId?: string;
  owningService?: string;
  action?: string;
  actorUserId?: string;
  memberId?: string;
  fromUtc?: string;
  toUtc?: string;
  search?: string;
}

export function listAuditTrailServices() {
  return apiGet<ApiEnvelope<AuditTrailServiceOption[]>>("/api/v1/audit-trail/services");
}

export function listAuditTrailActions(owningService?: string) {
  const params = owningService ? `?owningService=${encodeURIComponent(owningService)}` : "";
  return apiGet<ApiEnvelope<{ owningService: string | null; actions: string[] }>>(`/api/v1/audit-trail/actions${params}`);
}

export function listAuditTrail(filters: AuditTrailFilters = {}, pageNumber = 1, pageSize = 25) {
  const params = new URLSearchParams({
    pageNumber: String(pageNumber),
    pageSize: String(pageSize),
  });
  for (const [key, value] of Object.entries(filters)) {
    if (value?.trim()) params.set(key, value.trim());
  }
  return apiGet<ApiEnvelope<AuditTrailPage>>(`/api/v1/audit-trail?${params.toString()}`);
}
