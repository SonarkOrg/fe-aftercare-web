import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { RestrictedState } from '../models/restriction.model';

/** A 403 RESTRICTED seen by the HTTP layer (PRIV-A-07), so the patient file can show its panel whichever tab asked. */
export interface RestrictedSignal { patientId: number | null; state: RestrictedState }

@Injectable({ providedIn: 'root' })
export class RestrictionSignalService {
  readonly restricted$ = new Subject<RestrictedSignal>();
}
