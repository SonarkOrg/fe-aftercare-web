import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AccessRestriction, AccessRestrictionRequest, RestrictionOverride, RestrictionOverrideRequest } from '../models/restriction.model';

/** LRSSS art. 7 access restrictions of one patient (PRIV-A-07). */
@Injectable({ providedIn: 'root' })
export class RestrictionService {
  private readonly base = `${environment.apiUrl}/patients`;

  constructor(private http: HttpClient) {}

  /** RESTRICTION_MANAGE. */
  list(patientId: number): Observable<AccessRestriction[]> {
    return this.http.get<AccessRestriction[]>(`${this.base}/${patientId}/restrictions`);
  }

  /** RESTRICTION_MANAGE. */
  create(patientId: number, body: AccessRestrictionRequest): Observable<AccessRestriction> {
    return this.http.post<AccessRestriction>(`${this.base}/${patientId}/restrictions`, body);
  }

  /** RESTRICTION_MANAGE. */
  revoke(patientId: number, restrictionId: number): Observable<AccessRestriction> {
    return this.http.post<AccessRestriction>(`${this.base}/${patientId}/restrictions/${restrictionId}/revoke`, {});
  }

  /** CLINICAL_READ: art. 7 al. 2, opens the file for 60 minutes; logged and reviewed. */
  override(patientId: number, body: RestrictionOverrideRequest): Observable<RestrictionOverride> {
    return this.http.post<RestrictionOverride>(`${this.base}/${patientId}/restriction-override`, body);
  }
}
