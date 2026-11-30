import { AlertSeverity } from './alert.model';

export type Language = 'FR' | 'EN';
/** PRIV-A-45: who may re-grant consent right after a contact change. SECOND_PERSON is the default. */
export type ConsentRegrantPolicy = 'SECOND_PERSON' | 'CONFIRM_WITH_REASON';
export const CONSENT_REGRANT_POLICIES: ConsentRegrantPolicy[] = ['SECOND_PERSON', 'CONFIRM_WITH_REASON'];

export interface ClinicSettingsRequest {
  name: string;
  addressLine: string | null;
  city: string | null;
  province: string;
  postalCode: string | null;
  phone: string | null;
  defaultLanguage: Language;
  notifySeverities: AlertSeverity[];
  /** PRIV-A-17: null or absent = unchanged. */
  collectGender?: boolean | null;
  collectAddress?: boolean | null;
  /** PRIV-A-45: null or absent = unchanged. */
  consentRegrantPolicy?: ConsentRegrantPolicy | null;
}

export interface ClinicSettings extends ClinicSettingsRequest {
  /** PRIV-A-17: gender and address are collected only when the clinic switched them on. */
  collectGender: boolean;
  collectAddress: boolean;
  consentRegrantPolicy: ConsentRegrantPolicy;
  updatedAt: string | null;
  updatedByName: string | null;
}
