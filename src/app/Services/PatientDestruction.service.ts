import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Destruction, DestroyRequest, DestroyResult, DestructionPreview } from '../models/patient-destruction.model';

export interface CsvFile { blob: Blob; filename: string }

/** PRIV-A-10. Both patient calls are PATIENT_DELETE (ADMIN); the register of destructions is SETTINGS_MANAGE. */
@Injectable({ providedIn: 'root' })
export class PatientDestructionService {
  private readonly base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  preview(patientId: number): Observable<DestructionPreview> {
    return this.http.get<DestructionPreview>(`${this.base}/patients/${patientId}/destruction-preview`);
  }

  /** Irreversible. The caller must send exactly one. */
  destroy(patientId: number, body: DestroyRequest): Observable<DestroyResult> {
    return this.http.post<DestroyResult>(`${this.base}/patients/${patientId}/destroy`, body);
  }

  list(): Observable<Destruction[]> {
    return this.http.get<Destruction[]>(`${this.base}/settings/destructions`);
  }

  csv(): Observable<CsvFile> {
    return this.http.get(`${this.base}/settings/destructions`, { params: new HttpParams().set('format', 'csv'), responseType: 'blob', observe: 'response' }).pipe(
      map(r => {
        const m = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '');
        return { blob: r.body as Blob, filename: m ? m[1] : 'destroyed-files.csv' };
      })
    );
  }
}
