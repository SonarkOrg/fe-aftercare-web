import { FollowUp } from './follow-up.model';
import type { ContactConsent } from './notification.model';

export interface Patient {
  id?: number; // Optional: not present when adding a new patient
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  gender: string | null;
  dateOfBirth?: string | null; // optional on the add form
  address: Address | null;
  activeFollowUp?: FollowUp | null;
  /** Null when the caller lacks CLINICAL_READ. */
  unresolvedAlertCount?: number | null;
  /** Read-only (phase 1A): changed only through PUT /patients/{id}/contact-consent. */
  contactConsent?: ContactConsent;
}

export interface Address {
  city: string | null;
  state: string | null;
  zip: string | null;
}

/** One row of GET /patients (PRIV-A-03): who the person is, never a contact value, gender or address. */
export interface PatientListItem {
  id: number;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  contactConsent: ContactConsent;
  hasEmail: boolean;
  hasPhone: boolean;
  /** Null (or absent) without CLINICAL_READ. */
  activeFollowUp?: FollowUp | null;
  /** Null (or absent) without CLINICAL_READ. */
  unresolvedAlertCount?: number | null;
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  hasMore: boolean;
}

export interface PatientListQuery {
  q?: string;
  ids?: number[];
  activeFollowUp?: boolean;
  page?: number;
  size?: number;
}
