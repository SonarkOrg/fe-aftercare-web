import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SecuritySignal, SecuritySignalFilter } from '../models/security-signal.model';

@Injectable({ providedIn: 'root' })
export class SecuritySignalsService {
  constructor(private http: HttpClient) {}

  list(filter: SecuritySignalFilter = {}): Observable<SecuritySignal[]> {
    let params = new HttpParams();
    if (filter.from) { params = params.set('from', filter.from); }
    if (filter.to) { params = params.set('to', filter.to); }
    if (filter.acknowledged !== undefined) { params = params.set('acknowledged', String(filter.acknowledged)); }
    return this.http.get<SecuritySignal[]>(`${environment.apiUrl}/reports/security-signals`, { params });
  }

  acknowledge(id: number): Observable<SecuritySignal> {
    return this.http.post<SecuritySignal>(`${environment.apiUrl}/reports/security-signals/${id}/acknowledge`, null);
  }
}
