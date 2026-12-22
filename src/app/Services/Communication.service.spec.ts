import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { CommunicationRequest } from '../models/communication.model';
import { CommunicationService } from './Communication.service';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('CommunicationService (PRIV-A-25)', () => {
  const api = environment.apiUrl;
  let http: HttpTestingController;
  let service: CommunicationService;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [], providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CommunicationService);
  });
  afterEach(() => http.verify());

  it('lists the entries of one patient with GET /patients/{id}/communications', () => {
    let got: unknown;
    service.list(5).subscribe(r => (got = r));
    const r = http.expectOne(`${api}/patients/5/communications`);
    expect(r.request.method).toBe('GET');
    r.flush([{ id: 1 }]);
    expect(got).toEqual([{ id: 1 }] as never);
  });

  it('records an entry with POST /patients/{id}/communications and the exact body', () => {
    const body: CommunicationRequest = {
      communicatedOn: '2026-11-30', nature: 'OTHER', natureDetail: 'Zzz-Test détail', recipientKind: 'LAWYER', recipientName: 'Zzz-Test Destinataire',
      purpose: 'Zzz-Test finalité', justification: 'Zzz-Test justification', correctsId: 9
    };
    service.record(5, body).subscribe();
    const r = http.expectOne(`${api}/patients/5/communications`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(body);
    r.flush({});
  });

  it('GETs the report with from, to and format=json', () => {
    service.report('2026-01-01', '2026-11-30').subscribe();
    const r = http.expectOne(x => x.url === `${api}/reports/communications`);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('from')).toBe('2026-01-01');
    expect(r.request.params.get('to')).toBe('2026-11-30');
    expect(r.request.params.get('format')).toBe('json');
    r.flush({ from: '2026-01-01', to: '2026-11-30', rows: [] });
  });

  it('downloads the CSV as a blob with format=csv and gives the server filename, else a computed one', () => {
    let name = '';
    service.csv('2026-01-01', '2026-11-30').subscribe(f => (name = f.filename));
    const r = http.expectOne(x => x.url === `${api}/reports/communications`);
    expect(r.request.params.get('format')).toBe('csv');
    expect(r.request.responseType).toBe('blob');
    r.flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="communications-register-A_B.csv"' } });
    expect(name).toBe('communications-register-A_B.csv');

    service.csv('2026-01-01', '2026-11-30').subscribe(f => (name = f.filename));
    http.expectOne(x => x.url === `${api}/reports/communications`).flush(new Blob(['x']));
    expect(name).toBe('communications-register-2026-01-01_2026-11-30.csv');
  });
});
