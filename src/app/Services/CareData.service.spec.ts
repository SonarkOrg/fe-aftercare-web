import { TestBed } from '@angular/core/testing';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { SEED_RULES, JANE_ROW, alertDto, appointment, checkInDto, followUp, patientPage, providePermissions } from '../testing/fixtures';
import { addDays, businessToday } from '../shared/link.util';
import { CareDataService } from './CareData.service';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('CareDataService', () => {
  const api = environment.apiUrl;
  let http: HttpTestingController;
  let svc: CareDataService;

  const setup = (role: 'NURSE' | 'RECEPTION') => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [], providers: [providePermissions(role), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    svc = TestBed.inject(CareDataService);
  };
  /** http.match REMOVES what it returns from the open list, so the predicate must do all the selecting. */
  const patientReqs = (match: (r: TestRequest) => boolean = () => true): TestRequest[] =>
    http.match(r => r.url === `${api}/patients` && match({ request: r } as TestRequest));

  /** Answers the three feeds of a clinical load with the given contents. */
  const feeds = (alerts: unknown[], checkIns: unknown[], appts: unknown[]) => {
    http.expectOne(r => r.url === `${api}/alerts`).flush(alerts);
    http.expectOne(r => r.url === `${api}/check-ins`).flush(checkIns);
    http.expectOne(r => r.url === `${api}/appointments`).flush(appts);
  };

  beforeEach(() => setup('NURSE'));
  afterEach(() => http.verify());

  describe('loadDashboard', () => {
    it('fetches only the patients named by the feeds (ids) plus the active follow-ups, never the whole list', () => {
      const today = businessToday();
      let snap: any;
      svc.loadDashboard().subscribe(s => (snap = s));
      feeds([alertDto({ patientId: 5 })], [checkInDto({ patientId: 6, followUpId: 12 })], [appointment({ patientId: 5 }), appointment({ id: 5, patientId: 7 })]);
      const ids = patientReqs(r => r.request.params.has('ids'));
      expect(ids.length).toBe(1);
      expect(ids[0].request.params.get('ids')).toBe('5,6,7');
      expect(ids[0].request.params.has('q')).toBeFalse();
      ids[0].flush(patientPage([{ ...JANE_ROW, id: 5 }, { ...JANE_ROW, id: 6, firstName: 'Bob' }, { ...JANE_ROW, id: 7, firstName: 'Cy' }], { size: 100 }));
      const active = http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true');
      expect(active.request.params.get('size')).toBe('100');
      active.flush(patientPage([]));
      expect(snap.today).toBe(today);
      expect(snap.rows.map((r: any) => r.patient.id).sort()).toEqual([5, 6, 7]);
    });

    it('never sends a request to /patients without parameters', () => {
      svc.loadDashboard().subscribe();
      feeds([], [], []);
      http.expectNone(r => r.url === `${api}/patients` && r.params.keys().length === 0);
      // nothing in any feed: no ids request, only the active follow-up list
      http.expectNone(r => r.url === `${api}/patients` && r.params.has('ids'));
      http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true').flush(patientPage([]));
    });

    it('101 distinct ids make two requests of at most 100', () => {
      const appts = Array.from({ length: 101 }, (_, i) => appointment({ id: 100 + i, patientId: i + 1 }));
      svc.loadDashboard().subscribe();
      feeds([], [], appts);
      const ids = patientReqs(r => r.request.params.has('ids'));
      expect(ids.length).toBe(2);
      expect(ids[0].request.params.get('ids')!.split(',').length).toBe(100);
      expect(ids[1].request.params.get('ids')).toBe('101');
      ids.forEach(r => r.flush(patientPage([], { size: 100 })));
      http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true').flush(patientPage([]));
    });

    it('a patient who is only in the active follow-up result (no check-in, alert or appointment) still yields a row', () => {
      const today = businessToday();
      let snap: any;
      svc.loadDashboard().subscribe(s => (snap = s));
      feeds([], [], []);
      const fu = followUp({ patientId: 9, id: 19, dischargeDate: addDays(today, -3), endDate: addDays(today, 4) });
      http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true')
        .flush(patientPage([{ ...JANE_ROW, id: 9, activeFollowUp: fu }]));
      http.expectOne(`${api}/questionnaires/7`).flush({ id: 7, rules: SEED_RULES, questionnaire: {} });
      expect(snap.rows.length).toBe(1);
      expect(snap.rows[0].patient.id).toBe(9);
      expect(snap.rows[0].missedYesterday).toBeTrue();
      expect(snap.rows[0].painThreshold).toBe(7);
    });

    it('a patient found by id and by the active list appears once; later active pages are followed', () => {
      let snap: any;
      svc.loadDashboard().subscribe(s => (snap = s));
      feeds([alertDto({ patientId: 5 })], [], []);
      patientReqs(r => r.request.params.has('ids'))[0].flush(patientPage([{ ...JANE_ROW, id: 5 }], { size: 100 }));
      const first = http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true' && r.params.get('page') === '0');
      first.flush(patientPage([{ ...JANE_ROW, id: 5 }], { size: 100, hasMore: true }));
      const second = http.expectOne(r => r.url === `${api}/patients` && r.params.get('activeFollowUp') === 'true' && r.params.get('page') === '1');
      second.flush(patientPage([{ ...JANE_ROW, id: 8, firstName: 'Zed' }], { page: 1, size: 100 }));
      expect(snap.rows.map((r: any) => r.patient.id).sort()).toEqual([5, 8]);
    });

    it('a failed questionnaire definition does not fail the snapshot and is not cached', () => {
      const today = businessToday();
      const fu = followUp({ dischargeDate: addDays(today, -3), endDate: addDays(today, 4) });
      let snap: any;
      let failed = false;
      svc.loadDashboard().subscribe({ next: s => (snap = s), error: () => (failed = true) });
      feeds([], [], []);
      http.expectOne(r => r.url === `${api}/patients` && r.params.has('activeFollowUp')).flush(patientPage([{ ...JANE_ROW, activeFollowUp: fu }]));
      http.expectOne(`${api}/questionnaires/7`).flush('boom', { status: 500, statusText: 'Server Error' });
      expect(failed).toBeFalse();
      expect(snap.rows[0].painThreshold).toBeNull();
      svc.loadDashboard().subscribe(s => (snap = s));
      feeds([], [], []);
      http.expectOne(r => r.url === `${api}/patients` && r.params.has('activeFollowUp')).flush(patientPage([{ ...JANE_ROW, activeFollowUp: fu }]));
      http.expectOne(`${api}/questionnaires/7`).flush({ id: 7, rules: SEED_RULES, questionnaire: {} });
      expect(snap.rows[0].painThreshold).toBe(7);
    });

    it('without CLINICAL_READ it asks only for the schedule and the patients on it (no feeds, no active list)', () => {
      setup('RECEPTION');
      let snap: any;
      svc.loadDashboard().subscribe(s => (snap = s));
      http.expectOne(r => r.url === `${api}/appointments`).flush([appointment({ patientId: 5 })]);
      http.expectNone(r => r.url === `${api}/alerts`);
      http.expectNone(r => r.url === `${api}/check-ins`);
      http.expectNone(r => r.url === `${api}/patients` && r.params.has('activeFollowUp'));
      http.expectOne(r => r.url === `${api}/patients` && r.params.get('ids') === '5')
        .flush(patientPage([{ ...JANE_ROW, activeFollowUp: null, unresolvedAlertCount: null }], { size: 100 }));
      expect(snap.rows.length).toBe(1);
      expect(snap.alerts).toEqual([]);
    });
  });

  describe('loadPage', () => {
    it('asks the feeds and the first page at the same time (no waiting for the feeds first)', () => {
      let out: any;
      svc.loadPage({ page: 0, size: 50 }).subscribe(x => (out = x));
      const list = http.expectOne(q => q.url === `${api}/patients`);
      expect(list.request.urlWithParams).toBe(`${api}/patients?page=0&size=50`);
      list.flush(patientPage([JANE_ROW], { hasMore: true }));
      feeds([], [], []);
      expect(out.rows.length).toBe(1);
      expect(out.hasMore).toBeTrue();
      expect(out.feeds.today).toBe(businessToday());
    });
  });

  describe('feeds and pageRows (Patients page)', () => {
    it('one set of feeds serves any number of pages; rows exist only for the loaded patients', () => {
      let f: any;
      svc.feeds().subscribe(x => (f = x));
      feeds([alertDto({ patientId: 5 })], [], []);
      expect(f.alerts.length).toBe(1);
      let out: any;
      svc.pageRows(f, { q: 'ja', page: 0, size: 50 }).subscribe(x => (out = x));
      const r = http.expectOne(q => q.url === `${api}/patients`);
      expect(r.request.urlWithParams).toBe(`${api}/patients?q=ja&page=0&size=50`);
      r.flush(patientPage([JANE_ROW], { hasMore: true }));
      expect(out.rows.length).toBe(1);
      expect(out.rows[0].unresolved).toBe(1);
      expect(out.hasMore).toBeTrue();
      expect(out.page).toBe(0);
      http.expectNone(q => q.url === `${api}/alerts`);
    });
  });
});
