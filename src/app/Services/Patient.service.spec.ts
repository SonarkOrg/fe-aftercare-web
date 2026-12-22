import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { PatientService } from './Patient.service';
import { Patient } from '../models/patient.model';
import { environment } from '../../environments/environment';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('PatientService', () => {
  let service: PatientService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/patients`;
  const patient: Patient = {
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
    phone: '5551234567',
    gender: 'female',
    address: { city: 'Austin', state: 'TX', zip: '73301' }
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [], providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()] });
    service = TestBed.inject(PatientService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('addPatient should POST to /patients/register', () => {
    service.addPatient(patient).subscribe(p => expect(p.id).toBe(1));
    const req = httpMock.expectOne(`${base}/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(patient);
    req.flush({ ...patient, id: 1 });
  });

  it('addPatient without confirmNew sends no query parameter', () => {
    service.addPatient(patient).subscribe();
    const req = httpMock.expectOne(r => r.url === `${base}/register`);
    expect(req.request.params.keys().length).toBe(0);
    req.flush({ ...patient, id: 1 });
  });

  it('addPatient with confirmNew sends ?confirmNew=true', () => {
    service.addPatient(patient, true).subscribe();
    const req = httpMock.expectOne(r => r.url === `${base}/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.params.get('confirmNew')).toBe('true');
    expect(req.request.urlWithParams).toBe(`${base}/register?confirmNew=true`);
    req.flush({ ...patient, id: 1 });
  });

  it('addPatient accepts a patient with only first and last name', () => {
    const minimal: Patient = { firstName: 'Zzz-Test', lastName: 'Seul', email: null, phone: null, gender: null, address: null };
    service.addPatient(minimal).subscribe();
    const req = httpMock.expectOne(`${base}/register`);
    expect(req.request.body).toEqual(minimal);
    req.flush({ ...minimal, id: 2 });
  });

  it('list sends exactly q, page and size', () => {
    service.list({ q: 'gag', page: 0, size: 50 }).subscribe(r => expect(r.items.length).toBe(0));
    const req = httpMock.expectOne(r => r.url === base);
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe(`${base}?q=gag&page=0&size=50`);
    req.flush({ items: [], page: 0, size: 50, hasMore: false });
  });

  it('list by ids sends ids=1,2 and no q', () => {
    service.list({ ids: [1, 2] }).subscribe();
    const req = httpMock.expectOne(r => r.url === base);
    expect(req.request.params.get('ids')).toBe('1,2');
    expect(req.request.params.has('q')).toBeFalse();
    req.flush({ items: [], page: 0, size: 100, hasMore: false });
  });

  it('list with activeFollowUp sends activeFollowUp=true', () => {
    service.list({ activeFollowUp: true, page: 1, size: 100 }).subscribe();
    const req = httpMock.expectOne(r => r.url === base);
    expect(req.request.params.get('activeFollowUp')).toBe('true');
    expect(req.request.params.get('page')).toBe('1');
    req.flush({ items: [], page: 1, size: 100, hasMore: false });
  });

  it('list without parameters sends none', () => {
    service.list({}).subscribe();
    const req = httpMock.expectOne(r => r.url === base);
    expect(req.request.params.keys().length).toBe(0);
    req.flush({ items: [], page: 0, size: 50, hasMore: false });
  });

  it('getPatient should GET /patients/:id', () => {
    service.getPatient(5).subscribe(p => expect(p.firstName).toBe('Jane'));
    const req = httpMock.expectOne(`${base}/5`);
    expect(req.request.method).toBe('GET');
    req.flush(patient);
  });

  it('deletePatient should DELETE /patients/:id', () => {
    service.deletePatient(5).subscribe();
    const req = httpMock.expectOne(`${base}/5`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
