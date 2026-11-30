/** PRIV-A-25: the LRSSS art. 265 communications register. Values mirror the API enums (CommunicationNature, RecipientKind, CommunicationSource). */
export type CommunicationNature = 'WHOLE_FILE' | 'FILE_EXTRACT' | 'DOCUMENT' | 'QUESTIONNAIRE_ANSWERS' | 'MESSAGES' | 'APPOINTMENT_INFO' | 'CONTACT_DETAILS' | 'OTHER';
export type RecipientKind = 'HEALTH_PROFESSIONAL' | 'ORGANISME' | 'INSURER' | 'LAWYER' | 'COURT_OR_POLICE' | 'DELEGATE' | 'SUBCONTRACTOR' | 'OTHER';
export type CommunicationSource = 'MANUAL' | 'EXPORT' | 'DELEGATION' | 'SYSTEM';

export const COMMUNICATION_NATURES: CommunicationNature[] = ['WHOLE_FILE', 'FILE_EXTRACT', 'DOCUMENT', 'QUESTIONNAIRE_ANSWERS', 'MESSAGES', 'APPOINTMENT_INFO', 'CONTACT_DETAILS', 'OTHER'];
export const RECIPIENT_KINDS: RecipientKind[] = ['HEALTH_PROFESSIONAL', 'ORGANISME', 'INSURER', 'LAWYER', 'COURT_OR_POLICE', 'DELEGATE', 'SUBCONTRACTOR', 'OTHER'];

/** One entry of GET /api/patients/{id}/communications (the recorder's subject is never sent, only the name). */
export interface Communication {
  id: number; patientId: number;
  /** Toronto calendar date, yyyy-MM-dd. */
  communicatedOn: string;
  nature: CommunicationNature; natureDetail: string | null;
  recipientKind: RecipientKind; recipientName: string; purpose: string; justification: string;
  source: CommunicationSource;
  /** Append-only: a correction is a new row pointing at the entry it corrects. */
  correctsId: number | null;
  recordedAt: string; recordedByName: string | null;
}

/** POST body: everything is a string on the wire (the API parses date and enums so a bad word is a field error). */
export interface CommunicationRequest {
  communicatedOn: string; nature: CommunicationNature; natureDetail: string | null;
  recipientKind: RecipientKind; recipientName: string; purpose: string; justification: string;
  correctsId: number | null;
}

/** One row of GET /api/reports/communications. */
export interface CommunicationReportRow {
  id: number; patientId: number | null; patientFirstName: string | null; patientLastName: string | null; patientDateOfBirth: string | null;
  communicatedOn: string; nature: CommunicationNature; natureDetail: string | null;
  recipientKind: RecipientKind; recipientName: string; purpose: string; justification: string;
  source: CommunicationSource; correctsId: number | null; recordedAt: string; recordedByName: string | null;
}

/** The window actually used (defaults applied) and its rows, newest first. No row cap. */
export interface CommunicationReport { from: string; to: string; rows: CommunicationReportRow[] }
