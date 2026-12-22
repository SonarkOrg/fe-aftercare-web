import { SHARED_DECLARATIONS } from '../../testing/shared-declarations';
import { accessLinkInputs } from '../../testing/access-link-inputs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { ContactConsent } from '../../models/notification.model';
import { Patient, PatientListItem } from '../../models/patient.model';
import { SendLinkComponent } from '../../shared/send-link/send-link.component';
import { AccessLinkComponent } from '../../shared/access-link/access-link.component';
import { JANE, JANE_ROW, appointment, appointmentDetail, patientPage } from '../../testing/fixtures';
import { AppointmentFormComponent } from './appointment-form.component';
import { I18nTestingModule } from '../../testing/i18n-testing.module';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('AppointmentFormComponent', () => {
  let fixture: ComponentFixture<AppointmentFormComponent>;
  let component: AppointmentFormComponent;
  let http: HttpTestingController;
  let el: HTMLElement;
  const api = environment.apiUrl;
  const code = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';

  function setup(params: Record<string, string>, query: Record<string, string>) {
    TestBed.configureTestingModule({
    declarations: [AppointmentFormComponent, AccessLinkComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule, SendLinkComponent],
    providers: [{
            provide: ActivatedRoute,
            useValue: { snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) } }
        }, provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
});
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AppointmentFormComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
  }

  afterEach(() => http.verify());

  /** A patient as the old tests wrote it, as one row of GET /patients (no contact values). */
  const asRow = (p: Patient): PatientListItem => ({
    ...JANE_ROW, id: p.id!, firstName: p.firstName, lastName: p.lastName, contactConsent: p.contactConsent as ContactConsent
  });
  /** The single-patient fetch of ?patientId= and of edit mode: GET /patients?ids=<id>. */
  const flushById = (id: number, patients: Patient[]) => {
    const req = http.expectOne(r => r.url === `${api}/patients` && r.params.get('ids') === String(id));
    expect(req.request.params.has('q')).toBeFalse();
    req.flush(patientPage(patients.map(asRow), { size: 100 }));
  };

  it('A-44: a create that returns no code offers « Send link » instead of a copy field', async () => {
    setup({}, { patientId: '5' });
    fixture.detectChanges();
    flushById(5, [JANE]);
    fixture.detectChanges();
    await fixture.whenStable();
    component.submit();
    http.expectOne(`${api}/appointments`).flush({ appointment: appointment({ id: 9 }), accessCode: null }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Appointment created.');
    expect(el.querySelector('.access-link')).toBeNull();
    expect(el.querySelector('#created-send-link')).not.toBeNull();
    expect(el.querySelector('#created-send-link button')).not.toBeNull();
  });

  it('with a code (CLINICAL_READ) the copy field shows and Send link does not', async () => {
    setup({}, { patientId: '5' });
    fixture.detectChanges();
    flushById(5, [JANE]);
    fixture.detectChanges();
    await fixture.whenStable();
    component.submit();
    http.expectOne(`${api}/appointments`).flush({ appointment: appointment({ id: 9 }), accessCode: code }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(el.querySelector('.access-link')).not.toBeNull();
    expect(el.querySelector('#created-send-link')).toBeNull();
  });

  it('preselects the patient from the query param and creates with a Toronto-local scheduledAt', async () => {
    setup({}, { patientId: '5' });
    fixture.detectChanges();
    flushById(5, [JANE]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el.querySelector('#ap-patient') as HTMLInputElement).value).toContain('Jane Doe');
    expect(component.patientId).toBe(5);

    component.type = 'SURGERY';
    component.specialty = 'ORTHOPEDIC_SURGERY';
    component.date = '2026-10-16';
    component.time = '08:00';
    component.durationMinutes = 60;
    component.location = ' Bloc 2 ';
    component.clinician = '';
    component.submit();
    const req = http.expectOne(`${api}/appointments`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      patientId: 5, type: 'SURGERY', specialty: 'ORTHOPEDIC_SURGERY', scheduledAt: '2026-10-16T08:00:00',
      durationMinutes: 60, location: 'Bloc 2', clinician: null
    });
    req.flush({ appointment: appointment({ id: 9 }), accessCode: code }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Appointment created.');
    expect((el.querySelector('.access-link input') as HTMLInputElement).value).toContain('/q/' + code);
    expect(accessLinkInputs(fixture)).toEqual([{ kind: 'appointment', targetId: 9 }]);
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('#go-to-appointment')!.getAttribute('href')).toBe('/appointments/9');
  });

  it('requires a patient', () => {
    setup({}, {});
    fixture.detectChanges();
    http.expectNone(r => r.url === `${api}/patients`);
    component.submit();
    http.expectNone(`${api}/appointments`);
    expect(component.error).toBe('Select a patient.');
  });

  it('shows 400 field errors and the 409 messages', () => {
    setup({}, { patientId: '5' });
    fixture.detectChanges();
    flushById(5, [JANE]);

    component.submit();
    http.expectOne(`${api}/appointments`).flush(
      { status: 400, error: 'VALIDATION_FAILED', message: '', fieldErrors: { scheduledAt: 'must be in the future' } },
      { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Date and time: Must be in the future.');

    component.submit();
    http.expectOne(`${api}/appointments`).flush(
      { status: 409, error: 'NO_ACTIVE_QUESTIONNAIRE', message: '', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('No active questionnaire for this appointment type.');

    component.submit();
    http.expectOne(`${api}/appointments`).flush(
      { status: 409, error: 'INVALID_STATE', message: '', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('This appointment can no longer be edited.');
  });

  it('edit mode loads the appointment, disables the patient, PUTs and navigates to the detail page', async () => {
    setup({ id: '4' }, {});
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    http.expectOne(`${api}/appointments/4`).flush(appointmentDetail({ scheduledAt: '2026-10-14T08:30:00', durationMinutes: 45, clinician: null }));
    flushById(5, [JANE]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((el.querySelector('#ap-patient') as HTMLInputElement).disabled).toBeTrue();
    expect((el.querySelector('#ap-date') as HTMLInputElement).value).toBe('2026-10-14');
    expect((el.querySelector('#ap-time') as HTMLInputElement).value).toBe('08:30');
    expect(el.querySelector('h1')!.textContent).toContain('Edit appointment');

    component.time = '09:00';
    component.submit();
    const req = http.expectOne(`${api}/appointments/4`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.scheduledAt).toBe('2026-10-14T09:00:00');
    expect('patientId' in req.request.body).toBeFalse();
    expect(req.request.body.durationMinutes).toBe(45);
    req.flush(appointment({ scheduledAt: '2026-10-14T09:00:00' }));
    expect(navigate).toHaveBeenCalledWith(['/appointments', 4]);
  });

  it('edit mode with a failed GET shows only the error, no form', () => {
    setup({ id: '4' }, {});
    fixture.detectChanges();
    http.expectOne(`${api}/appointments/4`).flush({}, { status: 500, statusText: 'Server Error' });
    http.expectNone(r => r.url === `${api}/patients`);
    fixture.detectChanges();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('#load-error')!.textContent).toContain('Server error. Please try again later.');
  });

  describe('clinic messages (consent) fieldset', () => {
    const unknown: Patient = { ...JANE, contactConsent: 'UNKNOWN' };

    async function ready(patient: Patient = unknown) {
      setup({}, { patientId: '5' });
      fixture.detectChanges();
      flushById(5, [patient]);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }
    const radios = () => Array.from(el.querySelectorAll('#ap-consent input[type=radio]')) as HTMLInputElement[];

    it('shows three radios, "Not asked yet" selected, when the patient consent is UNKNOWN (create mode)', async () => {
      await ready();
      expect(el.querySelector('#ap-consent legend')!.textContent).toBe('Clinic messages');
      expect(radios().map(r => r.parentElement!.textContent!.trim())).toEqual(['Accepts', 'Refuses', 'Not asked yet']);
      expect(radios().map(r => r.checked)).toEqual([false, false, true]);
    });

    it('is absent when consent is already answered, when the list has no consent field, and in edit mode', async () => {
      await ready({ ...JANE, contactConsent: 'GRANTED' });
      expect(el.querySelector('#ap-consent')).toBeNull();
    });

    it('is absent for a patient without the member (older payload)', async () => {
      await ready(JANE);
      expect(el.querySelector('#ap-consent')).toBeNull();
    });

    it('is absent in edit mode', async () => {
      setup({ id: '4' }, {});
      fixture.detectChanges();
      http.expectOne(`${api}/appointments/4`).flush(appointmentDetail());
      flushById(5, [unknown]);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el.querySelector('#ap-consent')).toBeNull();
    });

    it('"Not asked yet" behaves as today: no consent call, one POST', async () => {
      await ready();
      component.submit();
      const req = http.expectOne(`${api}/appointments`);
      expect(req.request.method).toBe('POST');
      req.flush({ appointment: appointment(), accessCode: code });
    });

    it('"Accepts" sends PUT contact-consent GRANTED first, then POST /appointments', async () => {
      await ready();
      radios()[0].click();
      fixture.detectChanges();
      component.submit();
      http.expectNone(`${api}/appointments`);
      const put = http.expectOne(`${api}/patients/5/contact-consent`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toEqual({ contactConsent: 'GRANTED' });
      http.expectNone(`${api}/appointments`);
      put.flush({ contactConsent: 'GRANTED' });
      const post = http.expectOne(`${api}/appointments`);
      expect(post.request.method).toBe('POST');
      post.flush({ appointment: appointment(), accessCode: code });
      fixture.detectChanges();
      expect(el.querySelector('.created')).not.toBeNull();
    });

    it('"Refuses" sends WITHDRAWN', async () => {
      await ready();
      radios()[1].click();
      fixture.detectChanges();
      component.submit();
      const put = http.expectOne(`${api}/patients/5/contact-consent`);
      expect(put.request.body).toEqual({ contactConsent: 'WITHDRAWN' });
      put.flush({ contactConsent: 'WITHDRAWN' });
      http.expectOne(`${api}/appointments`).flush({ appointment: appointment(), accessCode: code });
    });

    it('consent saved but create refused: both are said, and a retry sends no second consent call', async () => {
      await ready();
      radios()[0].click();
      fixture.detectChanges();
      component.submit();
      http.expectOne(`${api}/patients/5/contact-consent`).flush({ contactConsent: 'GRANTED' });
      http.expectOne(`${api}/appointments`).flush({ status: 409, error: 'NO_ACTIVE_QUESTIONNAIRE', message: 'x', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();
      expect(component.created).toBeNull();
      expect(el.querySelector('.error-message')).not.toBeNull();
      expect(el.querySelector('.consent-saved')!.textContent).toContain('The answer about clinic messages is saved in the file');
      expect(el.querySelector('#ap-consent')).toBeNull();
      component.submit();
      http.expectNone(`${api}/patients/5/contact-consent`);
      http.expectOne(`${api}/appointments`).flush({ appointment: appointment(), accessCode: code });
    });

    it('a failed consent call creates nothing and shows the error', async () => {
      await ready();
      radios()[0].click();
      fixture.detectChanges();
      component.submit();
      http.expectOne(`${api}/patients/5/contact-consent`).flush({}, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      http.expectNone(`${api}/appointments`);
      expect(component.created).toBeNull();
      expect(component.saving).toBeFalse();
      expect(el.querySelector('.error-message')).not.toBeNull();
      expect(el.querySelector('form')).not.toBeNull();
    });

    it('changing the patient resets the choice to "Not asked yet"', async () => {
      await ready();
      radios()[0].click();
      fixture.detectChanges();
      expect(component.consentChoice).toBe('GRANTED');
      component.patientChanged();
      expect(component.consentChoice).toBe('UNKNOWN');
    });
  });

  describe('patient type-ahead (PRIV-A-03)', () => {
    const WAIT = AppointmentFormComponent.SEARCH_DEBOUNCE_MS + 50;
    const wait = (ms = WAIT) => new Promise(r => setTimeout(r, ms));
    const box = () => el.querySelector('#ap-patient') as HTMLInputElement;
    const type = (text: string) => {
      box().value = text;
      box().dispatchEvent(new Event('input', { bubbles: true }));
    };
    const key = (k: string) => {
      box().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    const options = () => Array.from(el.querySelectorAll('#ap-patient-list [role=option]')) as HTMLElement[];
    const search = (q: string) => http.expectOne(r => r.url === `${api}/patients` && r.params.get('q') === q);
    const bob: PatientListItem = { ...JANE_ROW, id: 6, firstName: 'Zzz-Bob', lastName: 'Roy', dateOfBirth: '1975-07-08', contactConsent: 'UNKNOWN' };

    async function ready() {
      setup({}, {});
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('is a combobox (not a select) with the ticket label as placeholder, and asks nothing on open', async () => {
      await ready();
      http.expectNone(r => r.url === `${api}/patients`);
      expect(box().getAttribute('role')).toBe('combobox');
      expect(box().getAttribute('aria-expanded')).toBe('false');
      expect(box().getAttribute('placeholder')).toBe('Search a patient (name)');
      expect(el.querySelector('select#ap-patient')).toBeNull();
    });

    it('typing "ro" asks ?q=ro&page=0&size=10 after the debounce, and not before', async () => {
      await ready();
      type('ro');
      await wait(AppointmentFormComponent.SEARCH_DEBOUNCE_MS - 150);
      http.expectNone(r => r.url === `${api}/patients`);
      await wait(200);
      const req = search('ro');
      expect(req.request.urlWithParams).toBe(`${api}/patients?q=ro&page=0&size=10`);
      req.flush(patientPage([asRow(JANE), bob], { size: 10 }));
      fixture.detectChanges();
      expect(box().getAttribute('aria-expanded')).toBe('true');
      expect(options().length).toBe(2);
      expect(options()[1].textContent).toContain('Zzz-Bob Roy');
      expect(options()[1].textContent).toContain('1975');
    });

    it('ArrowDown then Enter selects the patient, fills the box and shows the consent question for UNKNOWN', async () => {
      await ready();
      type('zzz');
      await wait();
      search('zzz').flush(patientPage([asRow(JANE), bob], { size: 10 }));
      fixture.detectChanges();
      key('ArrowDown');
      key('ArrowDown');
      expect(box().getAttribute('aria-activedescendant')).toBe(options()[1].id);
      expect(options()[1].getAttribute('aria-selected')).toBe('true');
      key('Enter');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(component.patientId).toBe(6);
      expect(box().value).toBe('Zzz-Bob Roy');
      expect(box().getAttribute('aria-expanded')).toBe('false');
      expect(el.querySelector('#ap-consent')).not.toBeNull();
      key('ArrowUp'); // no results open any more: nothing throws, selection stays
      expect(component.patientId).toBe(6);
    });

    it('Escape closes the list without choosing', async () => {
      await ready();
      type('zzz');
      await wait();
      search('zzz').flush(patientPage([bob], { size: 10 }));
      fixture.detectChanges();
      key('ArrowDown');
      key('Escape');
      expect(options().length).toBe(0);
      expect(component.patientId).toBeNull();
    });

    it('editing the text after a choice clears the patient', async () => {
      await ready();
      type('zzz');
      await wait();
      search('zzz').flush(patientPage([bob], { size: 10 }));
      fixture.detectChanges();
      key('ArrowDown');
      key('Enter');
      expect(component.patientId).toBe(6);
      type('Zzz-Bo');
      expect(component.patientId).toBeNull();
      await wait();
      search('Zzz-Bo').flush(patientPage([], { size: 10 }));
    });

    it('one letter sends nothing and says « Type at least 2 letters »', async () => {
      await ready();
      type('z');
      await wait();
      fixture.detectChanges();
      http.expectNone(r => r.url === `${api}/patients`);
      expect(el.querySelector('#ap-patient-status')!.textContent).toContain('Type at least 2 letters');
    });

    it('a health-number-shaped text is never sent', async () => {
      await ready();
      for (const t of ['TREM68541212', 'TREM 6854', 'trem.68']) {
        type(t);
        await wait();
      }
      http.expectNone(r => r.url === `${api}/patients`);
    });

    it('no result says « No matching patient »', async () => {
      await ready();
      type('nobody');
      await wait();
      search('nobody').flush(patientPage([], { size: 10 }));
      fixture.detectChanges();
      expect(options().length).toBe(0);
      expect(el.querySelector('#ap-patient-status')!.textContent).toContain('No matching patient');
    });

    it('a late answer for an older text is ignored', async () => {
      await ready();
      type('ab');
      await wait();
      const first = search('ab');
      type('abc');
      await wait();
      const second = search('abc');
      second.flush(patientPage([bob], { size: 10 }));
      first.flush(patientPage([asRow(JANE)], { size: 10 }));
      fixture.detectChanges();
      expect(options().length).toBe(1);
      expect(options()[0].textContent).toContain('Zzz-Bob');
    });

    it('?patientId= fills the box with the name from GET /patients?ids= and keeps the consent logic', async () => {
      setup({}, { patientId: '5' });
      fixture.detectChanges();
      flushById(5, [{ ...JANE, contactConsent: 'UNKNOWN' }]);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(box().value).toBe('Jane Doe');
      expect(component.patientId).toBe(5);
      expect(el.querySelector('#ap-consent')).not.toBeNull();
    });
  });
});
