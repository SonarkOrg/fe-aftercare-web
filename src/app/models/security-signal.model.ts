/** PRIV-A-05: one daily security signal. The API sends the actor's display name only, never the subject, and no patient. */
export type SecuritySignalKind = 'DISTINCT_PATIENTS' | 'REVEALS' | 'LIMIT_REACHED';

export const SECURITY_SIGNAL_KINDS: SecuritySignalKind[] = ['DISTINCT_PATIENTS', 'REVEALS', 'LIMIT_REACHED'];

export interface SecuritySignal {
  id: number;
  signalDay: string;
  kind: SecuritySignalKind;
  actorName: string | null;
  observed: number;
  threshold: number | null;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  acknowledgedByName: string | null;
}

export interface SecuritySignalFilter { from?: string; to?: string; acknowledged?: boolean }
