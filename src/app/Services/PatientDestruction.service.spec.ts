import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { PatientDestructionService } from './PatientDestruction.service';

describe('PatientDestructionService (PRIV-A-10)', () => {
  const api = environment.apiUrl;
  let http: HttpTestingController;
  let svc: PatientDestructionService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    svc = TestBed.inject(PatientDestructionService);
  });
  afterEach(() => http.verify());

  it('previews with GET, destroys with one POST of reason and last name, and lists with GET', () => {
    svc.preview(5).subscribe();
    expect(http.expectOne(`${api}/patients/5/destruction-preview`).request.method).toBe('GET');
    svc.destroy(5, { reason: 'PATIENT_REQUEST', confirmLastName: 'Zzz-Test' }).subscribe();
    const r = http.expectOne(`${api}/patients/5/destroy`);
    expect([r.request.method, r.request.body]).toEqual(['POST', { reason: 'PATIENT_REQUEST', confirmLastName: 'Zzz-Test' }]);
    svc.list().subscribe();
    expect(http.expectOne(`${api}/settings/destructions`).request.method).toBe('GET');
  });

  it('downloads the CSV as a blob and takes the file name from Content-Disposition', () => {
    let name = '';
    svc.csv().subscribe(f => (name = f.filename));
    const r = http.expectOne(x => x.url === `${api}/settings/destructions` && x.params.get('format') === 'csv');
    expect(r.request.responseType).toBe('blob');
    r.flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="destroyed-2026.csv"' } });
    expect(name).toBe('destroyed-2026.csv');
  });
});
