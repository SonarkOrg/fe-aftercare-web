import type { CommunicationRequest } from './communication.model';

/** PRIV-A-11. Mirrors PatientExportRequest.java: the API parses every word, so a bad value is a field error. */
export type ExportFormat = 'FHIR' | 'PDF';
export type ExportDestination = 'INTERNAL' | 'PATIENT' | 'THIRD_PARTY';

export interface PatientExportRequest {
  format: ExportFormat;
  destination: ExportDestination;
  includeDocuments: boolean;
  includeHealthNumber: boolean;
  /** Required for THIRD_PARTY (same shape as POST /communications), refused otherwise. */
  register?: CommunicationRequest;
}

export interface ExportFile { blob: Blob; filename: string }
