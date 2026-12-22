import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { SecuritySignalsService } from './SecuritySignals.service';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('SecuritySignalsService', () => {
  let http: HttpTestingController;
  let svc: SecuritySignalsService;
  const url = `${environment.apiUrl}/reports/security-signals`;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [], providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    svc = TestBed.inject(SecuritySignalsService);
  });
  afterEach(() => http.verify());

  it('GETs the list with only the params that are set', () => {
    svc.list({ acknowledged: false }).subscribe();
    const r = http.expectOne(x => x.url === url);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.keys()).toEqual(['acknowledged']);
    expect(r.request.params.get('acknowledged')).toBe('false');
    r.flush([]);
  });

  it('sends from and to when given and nothing when no filter is given', () => {
    svc.list({ from: '2026-10-01', to: '2026-10-15' }).subscribe();
    const a = http.expectOne(x => x.url === url);
    expect(a.request.params.get('from')).toBe('2026-10-01');
    expect(a.request.params.get('to')).toBe('2026-10-15');
    expect(a.request.params.has('acknowledged')).toBeFalse();
    a.flush([]);
    svc.list().subscribe();
    const b = http.expectOne(x => x.url === url);
    expect(b.request.params.keys()).toEqual([]);
    b.flush([]);
  });

  it('POSTs the acknowledge with an empty body', () => {
    svc.acknowledge(7).subscribe(s => expect(s.acknowledged).toBeTrue());
    const r = http.expectOne(`${url}/7/acknowledge`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toBeNull();
    r.flush({ id: 7, signalDay: '2026-10-13', kind: 'REVEALS', actorName: 'Zzz-Test', observed: 11, threshold: 10, acknowledged: true, acknowledgedAt: '2026-10-14T12:00:00Z', acknowledgedByName: 'Zzz-Admin' });
  });
});
