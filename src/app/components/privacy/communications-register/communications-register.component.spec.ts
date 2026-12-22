import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { CommunicationReport, CommunicationReportRow } from '../../../models/communication.model';
import { businessToday } from '../../../shared/link.util';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { me, providePermissions } from '../../../testing/fixtures';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { CommunicationsRegisterComponent } from './communications-register.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('CommunicationsRegisterComponent (PRIV-A-25)', () => {
  const api = environment.apiUrl;
  const url = `${api}/reports/communications`;
  const to = businessToday();
  const [ty, tm, td] = to.split('-');
  const from = `${Number(ty) - 1}-${tm}-${td}`; // the last 12 months (a 29 February "to" is a leap-day edge this spec does not cover)
  let fixture: ComponentFixture<CommunicationsRegisterComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const row = (over: Partial<CommunicationReportRow> = {}): CommunicationReportRow => ({
    id: 1, patientId: 5, patientFirstName: 'Zzz-Test', patientLastName: 'Patient', patientDateOfBirth: '1980-03-04', communicatedOn: '2026-11-20',
    nature: 'FILE_EXTRACT', natureDetail: null, recipientKind: 'INSURER', recipientName: 'Zzz-Test Assureur', purpose: 'Zzz-Test finalité',
    justification: 'Zzz-Test justification', source: 'MANUAL', correctsId: null, recordedAt: '2026-11-20T15:00:00Z', recordedByName: 'Dev Nurse', ...over
  });
  const report = (rows: CommunicationReportRow[], f = from, t = to): CommunicationReport => ({ from: f, to: t, rows });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    declarations: [CommunicationsRegisterComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule],
    providers: [providePermissions('ADMIN'), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CommunicationsRegisterComponent);
    el = fixture.nativeElement;
  });
  afterEach(() => http.verify());

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const isJson = (r: { url: string; params: { get(k: string): string | null } }) => r.url === url && r.params.get('format') === 'json';
  const init = async (rows: CommunicationReportRow[] = []) => {
    await settle();
    http.expectOne(isJson).flush(report(rows));
    await settle();
  };
  const type = async (sel: string, v: string) => {
    const e = q<HTMLInputElement>(sel);
    e.value = v;
    e.dispatchEvent(new Event('input'));
    await settle();
  };

  it('loads the last 12 months on open, shows the window in the date fields, and asks for JSON', async () => {
    await settle();
    const r = http.expectOne(isJson);
    expect(r.request.method).toBe('GET');
    expect(r.request.params.get('from')).toBe(from);
    expect(r.request.params.get('to')).toBe(to);
    r.flush(report([]));
    await settle();
    expect(q<HTMLInputElement>('#cr-from').value).toBe(from);
    expect(q<HTMLInputElement>('#cr-to').value).toBe(to);
    expect(q('h2').textContent).toContain('Communications register (s. 265)');
  });

  it('shows the empty state', async () => {
    await init([]);
    expect(el.textContent).toContain('No communication recorded for this period.');
    expect(el.querySelector('table')).toBeNull();
  });

  it('lists the columns for each entry: date, patient with birth date and a link to the file, information, recipient, purpose, justification, recorder', async () => {
    await init([row({ nature: 'OTHER', natureDetail: 'Zzz-Test détail' })]);
    const tr = q('tbody tr');
    const cell = (label: string) => tr.querySelector(`td[data-label="${label}"]`)!.textContent!.replace(/\s+/g, ' ').trim();
    expect(tr.querySelector('td.num')!.textContent).toContain('20 Nov 2026');
    const link = tr.querySelector<HTMLAnchorElement>('a.patient-link')!;
    expect(link.textContent).toContain('Zzz-Test Patient');
    expect(link.getAttribute('href')).toBe('/patients/5?tab=communications');
    expect(tr.textContent).toContain('4 Mar 1980');
    expect(cell('Information communicated')).toBe('Other · Zzz-Test détail');
    expect(cell('Recipient')).toBe('Insurer · Zzz-Test Assureur');
    expect(cell('Purpose')).toBe('Zzz-Test finalité');
    expect(cell('Justification (basis)')).toBe('Zzz-Test justification');
    expect(cell('Recorded by')).toContain('Dev Nurse');
  });

  it('shows the patient name WITHOUT a link when the viewer lacks CLINICAL_READ (a privacy officer cannot open the file)', async () => {
    const perms = me('NURSE').permissions.filter(p => p !== 'CLINICAL_READ' && p !== 'CLINICAL_WRITE');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
    declarations: [CommunicationsRegisterComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule],
    providers: [providePermissions('NURSE', { permissions: [...perms, 'AUDIT_READ'] }), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CommunicationsRegisterComponent);
    el = fixture.nativeElement;
    await init([row()]);
    expect(el.querySelector('a.patient-link')).toBeNull();
    expect(q('tbody tr').textContent).toContain('Zzz-Test Patient');
  });

  it('shows an entry whose patient file is gone with « — » instead of a link', async () => {
    await init([row({ patientId: null, patientFirstName: null, patientLastName: null, patientDateOfBirth: null })]);
    expect(el.querySelector('a.patient-link')).toBeNull();
    expect(q('tbody tr td.al-actor').textContent!.trim()).toBe('—');
  });

  it('lists a correction AND the entry it corrects; the original gets the « Corrected » chip and the correction says what it corrects', async () => {
    await init([row({ id: 2, correctsId: 1, purpose: 'Zzz-Test corrigée' }), row({ id: 1 })]);
    const rows = Array.from(el.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('.chip')).toBeNull();
    expect(rows[0].textContent).toContain('Corrects #1');
    expect(rows[1].querySelector('.chip__label')!.textContent).toBe('Corrected');
    expect(rows[1].querySelector('.chip--neutral')).not.toBeNull();
  });

  it('stacks the rows on a phone: the stacking class is on the table card and every cell carries its label', async () => {
    await init([row()]);
    expect(q('.table-card').classList.contains('audit-table--stack')).toBeTrue();
    const cells = Array.from(el.querySelectorAll('tbody tr td'));
    expect(cells.length).toBe(7);
    for (const c of cells) {
      expect(c.getAttribute('data-label')).withContext(c.textContent!).toBeTruthy();
    }
  });

  it('applies a new window: the dates change the request', async () => {
    await init([]);
    await type('#cr-from', '2026-01-01');
    await type('#cr-to', '2026-06-30');
    q<HTMLButtonElement>('.cr-apply').click();
    await settle();
    const r = http.expectOne(isJson);
    expect(r.request.params.get('from')).toBe('2026-01-01');
    expect(r.request.params.get('to')).toBe('2026-06-30');
    r.flush(report([row()], '2026-01-01', '2026-06-30'));
    await settle();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('refuses a start after the end, and a window over 400 days, without calling the API', async () => {
    await init([]);
    await type('#cr-from', '2026-07-01');
    await type('#cr-to', '2026-06-30');
    q<HTMLButtonElement>('.cr-apply').click();
    await settle();
    http.expectNone(isJson);
    expect(q('.cr-filter-error').textContent).toContain('start date');
    await type('#cr-from', '2024-01-01');
    await type('#cr-to', '2026-06-30');
    q<HTMLButtonElement>('.cr-apply').click();
    await settle();
    http.expectNone(isJson);
    expect(q('.cr-filter-error').textContent).toContain('400 days');
  });

  it('shows a translated error with a retry button, and reloads on retry', async () => {
    await settle();
    http.expectOne(isJson).flush({ status: 500, error: 'INTERNAL_ERROR', message: 'x', fieldErrors: {} }, { status: 500, statusText: 'x' });
    await settle();
    expect(q('.banner--error').textContent).toContain('Unexpected error');
    q<HTMLButtonElement>('.cr-retry').click();
    await settle();
    http.expectOne(isJson).flush(report([row()]));
    await settle();
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
    expect(el.querySelector('.banner--error')).toBeNull();
  });

  it('shows the translated field error when the API refuses the window', async () => {
    await settle();
    http.expectOne(isJson).flush({ status: 400, error: 'VALIDATION_FAILED', message: 'x', fieldErrors: { from: 'the window must not exceed 400 days' } }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(q('.banner--error').textContent).toContain('The range must not exceed 400 days.');
  });

  describe('CSV', () => {
    let createUrl: jasmine.Spy;
    let revoke: jasmine.Spy;
    let clicked: HTMLAnchorElement[];
    beforeEach(() => {
      clicked = [];
      createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:zzz-test');
      revoke = spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) { clicked.push(this); });
    });

    it('asks for format=csv with the applied window and saves the blob under the server filename', async () => {
      await init([row()]);
      q<HTMLButtonElement>('.cr-csv').click();
      await settle();
      const r = http.expectOne(x => x.url === url && x.params.get('format') === 'csv');
      expect(r.request.params.get('from')).toBe(from);
      expect(r.request.params.get('to')).toBe(to);
      expect(r.request.responseType).toBe('blob');
      r.flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="communications-register-A_B.csv"' } });
      await settle();
      expect(createUrl).toHaveBeenCalledTimes(1);
      expect(clicked.length).toBe(1);
      expect(clicked[0].download).toBe('communications-register-A_B.csv');
      expect(clicked[0].href).toContain('blob:zzz-test');
      expect(revoke).toHaveBeenCalledWith('blob:zzz-test');
      expect(q<HTMLButtonElement>('.cr-csv').disabled).toBeFalse();
    });

    it('downloads the window that is SHOWN, not edits typed since', async () => {
      await init([row()]);
      await type('#cr-from', '2020-01-01');
      q<HTMLButtonElement>('.cr-csv').click();
      await settle();
      const r = http.expectOne(x => x.params.get('format') === 'csv');
      expect(r.request.params.get('from')).toBe(from);
      r.flush(new Blob(['x']));
      await settle();
    });

    it('disables the button while the file is being fetched, and says so when it fails', async () => {
      await init([row()]);
      q<HTMLButtonElement>('.cr-csv').click();
      await settle();
      expect(q<HTMLButtonElement>('.cr-csv').disabled).toBeTrue();
      http.expectOne(x => x.params.get('format') === 'csv').flush(new Blob(['x']), { status: 500, statusText: 'x' });
      await settle();
      expect(q<HTMLButtonElement>('.cr-csv').disabled).toBeFalse();
      expect(q('.cr-csv-error').textContent).toContain('Could not download the CSV file');
      expect(clicked.length).toBe(0);
    });

    it('warns that the file holds patient names and birth dates', async () => {
      await init([row()]);
      expect(q('.cr-csv-help').textContent).toContain('names and dates of birth');
    });
  });
});
