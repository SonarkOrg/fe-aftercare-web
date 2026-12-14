import { AccessRole } from './me.model';

/** PRIV-A-07 (LRSSS art. 7): the parts of a file a patient can forbid a named person or a category to open. */
export type RestrictedSection = 'ALL' | 'DEMOGRAPHICS' | 'MEDICAL' | 'TIMELINE_NOTES' | 'DOCUMENTS' | 'MESSAGES' | 'FOLLOW_UPS_CHECKINS_ALERTS' | 'APPOINTMENTS';

export const RESTRICTED_SECTIONS: RestrictedSection[] = ['ALL', 'DEMOGRAPHICS', 'MEDICAL', 'TIMELINE_NOTES', 'DOCUMENTS', 'MESSAGES', 'FOLLOW_UPS_CHECKINS_ALERTS', 'APPOINTMENTS'];

/** A category can be a role the clinic has staff for; ADMIN is refused by the API (the clinic would lose its administrator). */
export type RestrictionRole = Exclude<AccessRole, 'ADMIN'>;
export const RESTRICTION_ROLES: RestrictionRole[] = ['PHYSICIAN', 'NURSE', 'RECEPTION'];

export type RestrictionTargetKind = 'STAFF' | 'ROLE';

/** GET /api/patients/{id}/restrictions (RESTRICTION_MANAGE): active and revoked, newest first. */
export interface AccessRestriction {
  id: number;
  targetKind: RestrictionTargetKind;
  targetStaffId: number | null;
  targetStaffName: string | null;
  targetRole: RestrictionRole | null;
  sections: RestrictedSection[];
  /** yyyy-MM-dd: the written notice of the patient (r.1 art. 3). */
  noticeReceivedOn: string;
  /** Where the paper notice is kept; never the notice itself. */
  noticeReference: string | null;
  consequencesExplained: boolean;
  recordedAt: string;
  recordedByName: string | null;
  revokedAt: string | null;
  revokedByName: string | null;
}

export interface AccessRestrictionRequest {
  targetKind: RestrictionTargetKind;
  targetStaffId?: number;
  targetRole?: RestrictionRole;
  sections: RestrictedSection[];
  noticeReceivedOn: string;
  noticeReference?: string;
  consequencesExplained: true;
}

/** POST …/restriction-override: both confirmations are required by the API. */
export interface RestrictionOverrideRequest {
  reason: 'LIFE_OR_INTEGRITY_AT_RISK';
  consentNotObtainableInTime: true;
}

/** What a 403 RESTRICTED says (`details`): the sections the caller may not open and whether art. 7 al. 2 emergency access is offered. */
export interface RestrictedState { sections: string[]; overridable: boolean }

/** POST …/restriction-override: the window the emergency access is open for (RestrictionOverrideDTO). */
export interface RestrictionOverride { patientId: number; startedAt: string; expiresAt: string; minutes: number }
