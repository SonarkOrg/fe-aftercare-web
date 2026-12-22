import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ExportFile, PatientExportRequest } from '../models/patient-export.model';

/** PRIV-A-11: POST /api/patients/{id}/export (CLINICAL_READ). The file is only ever held in memory by the caller; nothing is logged or stored. */
@Injectable({ providedIn: 'root' })
export class PatientExportService {
  private readonly base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  export(patientId: number, body: PatientExportRequest): Observable<ExportFile> {
    return this.http.post(`${this.base}/patients/${patientId}/export`, body, { responseType: 'blob', observe: 'response' }).pipe(
      map(r => {
        const m = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '');
        return { blob: r.body as Blob, filename: m ? m[1] : `dossier-${patientId}.${body.format === 'FHIR' ? 'json' : 'pdf'}` };
      }),
      catchError(err => this.parseBlobError(err))
    );
  }

  /** With responseType 'blob' an error body arrives as a Blob: turn it back into the JSON the error helpers read. */
  private parseBlobError(err: unknown): Observable<never> {
    if (!(err instanceof HttpErrorResponse) || !(err.error instanceof Blob)) {
      return throwError(() => err);
    }
    return from(err.error.text()).pipe(
      map(text => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return null;
        }
      }),
      switchMap(json => throwError(() => new HttpErrorResponse({
        error: json, headers: err.headers, status: err.status, statusText: err.statusText, url: err.url ?? undefined
      })))
    );
  }
}
