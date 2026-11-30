import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Communication, CommunicationReport, CommunicationRequest } from '../models/communication.model';

export interface CsvFile { blob: Blob; filename: string }

/** The LRSSS art. 265 communications register (PRIV-A-25). Append-only: there is no update or delete call, by design. */
@Injectable({ providedIn: 'root' })
export class CommunicationService {
  private readonly base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /** CLINICAL_READ: newest first, at most 200 (the API audits the read). */
  list(patientId: number): Observable<Communication[]> {
    return this.http.get<Communication[]>(`${this.base}/patients/${patientId}/communications`);
  }

  /** CLINICAL_WRITE. A correction is a new entry with `correctsId`. */
  record(patientId: number, body: CommunicationRequest): Observable<Communication> {
    return this.http.post<Communication>(`${this.base}/patients/${patientId}/communications`, body);
  }

  /** AUDIT_READ (admin or privacy officer): the register over a window of at most 400 days. */
  report(from: string, to: string): Observable<CommunicationReport> {
    return this.http.get<CommunicationReport>(`${this.base}/reports/communications`, { params: this.params(from, to, 'json') });
  }

  /** The same report as a CSV file; the separator and headers follow the staff language on the server. */
  csv(from: string, to: string): Observable<CsvFile> {
    return this.http.get(`${this.base}/reports/communications`, { params: this.params(from, to, 'csv'), responseType: 'blob', observe: 'response' }).pipe(
      map(r => {
        const m = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '');
        return { blob: r.body as Blob, filename: m ? m[1] : `communications-register-${from}_${to}.csv` };
      })
    );
  }

  private params(from: string, to: string, format: 'json' | 'csv'): HttpParams {
    return new HttpParams().set('from', from).set('to', to).set('format', format);
  }
}
