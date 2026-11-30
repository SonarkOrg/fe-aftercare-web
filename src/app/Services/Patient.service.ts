import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PageResponse, Patient, PatientListItem, PatientListQuery } from '../models/patient.model';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PatientService {

  private API_URL = `${environment.apiUrl}/patients`;

  constructor(private http: HttpClient) {}

  /**
   * Creates a patient. A possible duplicate answers 409 POSSIBLE_DUPLICATE (with `details.candidates`) before any write
   * unless `confirmNew` is true, which sends `?confirmNew=true`.
   */
  addPatient(patient: Patient, confirmNew?: boolean): Observable<Patient> {
    return this.http.post<Patient>(`${this.API_URL}/register`, patient, confirmNew ? { params: { confirmNew: 'true' } } : {});
  }

  /** One page of the directory: by name (q), by ids or the patients with an active follow-up. Never the whole list. */
  list(query: PatientListQuery): Observable<PageResponse<PatientListItem>> {
    let params = new HttpParams();
    if (query.q !== undefined) {
      params = params.set('q', query.q);
    }
    if (query.ids !== undefined) {
      params = params.set('ids', query.ids.join(','));
    }
    if (query.activeFollowUp) {
      params = params.set('activeFollowUp', 'true');
    }
    if (query.page !== undefined) {
      params = params.set('page', String(query.page));
    }
    if (query.size !== undefined) {
      params = params.set('size', String(query.size));
    }
    return this.http.get<PageResponse<PatientListItem>>(this.API_URL, { params });
  }

  getPatient(patientId: number): Observable<Patient> {
    return this.http.get<Patient>(`${this.API_URL}/${patientId}`);
  }

  deletePatient(patientId: number): Observable<void> {
    return this.http.delete<void>(`${this.API_URL}/${patientId}`);
  }
}
