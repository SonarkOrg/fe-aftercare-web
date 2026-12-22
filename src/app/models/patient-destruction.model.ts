/** PRIV-A-10: destroying a whole patient file (ADMIN, two steps). Counts only: the API never returns a name or content. */
export const DESTRUCTION_COUNT_KEYS = [
  'followUps', 'checkIns', 'alerts', 'appointments', 'intakes', 'notes', 'medicalItems', 'documents', 'messages',
  'contacts', 'careTeam', 'notifications', 'accessLinks', 'duplicateFlags', 'restrictions', 'communications'
] as const;
export type DestructionCountKey = typeof DESTRUCTION_COUNT_KEYS[number];
export type DestructionCounts = Record<DestructionCountKey, number>;

export const DESTRUCTION_REASONS = ['RETENTION_EXPIRED', 'PATIENT_REQUEST', 'CREATED_IN_ERROR', 'DUPLICATE_MERGED_ELSEWHERE'] as const;
export type DestructionReason = typeof DESTRUCTION_REASONS[number];

export interface DestructionPreview {
  patientId: number;
  counts: DestructionCounts;
  openItems: { activeFollowUps: number; futureAppointments: number };
}

export interface DestroyRequest { reason: DestructionReason; confirmLastName: string }

export interface DestroyResult { destructionId: number; destroyedAt: string; counts: DestructionCounts }

export interface Destruction {
  id: number;
  patientId: number;
  destroyedAt: string;
  destroyedByName: string | null;
  reason: DestructionReason;
  counts: DestructionCounts;
}
