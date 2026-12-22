import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { accessLinkInputs } from '../../testing/access-link-inputs';
import { BehaviorSubject } from 'rxjs';
import { SHARED_DECLARATIONS } from '../../testing/shared-declarations';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { By } from '@angular/platform-browser';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { QuestionnaireFormComponent } from '../../fhir/questionnaire-form/questionnaire-form.component';
import { CheckIn } from '../../models/follow-up.model';
import { AccessLinkComponent } from '../../shared/access-link/access-link.component';
import { addDays, businessToday } from '../../shared/link.util';
import { CLINIC, FULL_Q, JANE, alertDto, appointment, careTeamMember, contactPrefs, deskPatient, followUp, medical, conversation, missedAlert, provideCollection, providePermissions, ROLE_PERMISSIONS } from '../../testing/fixtures';
import { AccessRole } from '../../models/me.model';
import { MessageThreadComponent } from '../../shared/message-thread/message-thread.component';
import { PatientAuditComponent } from '../patient-file/patient-audit/patient-audit.component';
import { PatientEditComponent } from '../patient-file/patient-edit/patient-edit.component';
import { PatientExportComponent } from '../patient-file/patient-export/patient-export.component';
import { RegisterFieldsComponent } from '../patient-file/register-fields/register-fields.component';
import { PatientDestroyComponent } from '../patient-file/patient-destroy/patient-destroy.component';
import { PatientContactsComponent } from '../patient-file/patient-contacts/patient-contacts.component';
import { PatientDocumentsComponent } from '../patient-file/patient-documents/patient-documents.component';
import { PatientCommunicationsComponent } from '../patient-file/patient-communications/patient-communications.component';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ForbiddenInterceptor } from '../../auth/forbidden.interceptor';
import { RestrictionSignalService } from '../../Services/RestrictionSignal.service';
import { PatientRestrictionsComponent } from '../patient-file/patient-restrictions/patient-restrictions.component';
import { RestrictedPanelComponent } from '../patient-file/restricted-panel/restricted-panel.component';
import { PatientMedicalComponent } from '../patient-file/patient-medical/patient-medical.component';
import { PatientTimelineComponent } from '../patient-file/patient-timeline/patient-timeline.component';
import { AlertTableComponent } from '../alert-table/alert-table.component';
import { FollowUpFormComponent } from '../follow-up-form/follow-up-form.component';
import { ActorSelectComponent } from '../../shared/actor-select/actor-select.component';
import { SendLinkComponent } from '../../shared/send-link/send-link.component';
import { PatientDetailComponent } from './patient-detail.component';
import { I18nTestingModule } from '../../testing/i18n-testing.module';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-patient-notifications', template: '',
    standalone: false
})
class StubNotificationsComponent {
  @Input() patientId = 0;
  @Output() saved = new EventEmitter<any>();
}

describe('PatientDetailComponent', () => {
  let fixture: ComponentFixture<PatientDetailComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;
  const api = environment.apiUrl;
  const code = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
  let query: Record<string, string> = {};

  const checkIn = (id: number): CheckIn => ({
    id, followUpId: 11, checkInDate: '2026-10-1' + id, submittedAt: '2026-10-13T14:00:00Z', questionnaireDefinitionId: 7,
    questionnaireUrl: FULL_Q.url, questionnaireVersion: '1',
    response: {
      resourceType: 'QuestionnaireResponse', questionnaire: FULL_Q.url + '|1', status: 'completed',
      item: [{ linkId: 'PAIN', answer: [{ valueInteger: 4 }] }, { linkId: 'FEVER', answer: [{ valueBoolean: false }] }]
    }
  });

  beforeEach(async () => {
    query = {};
    await TestBed.configureTestingModule({
    declarations: [PatientDetailComponent, FollowUpFormComponent, AccessLinkComponent, AlertTableComponent,
        QuestionnaireFormComponent, PatientMedicalComponent, PatientContactsComponent, PatientTimelineComponent, PatientDocumentsComponent,
        PatientAuditComponent, PatientEditComponent, PatientDestroyComponent, PatientCommunicationsComponent, PatientExportComponent, RegisterFieldsComponent, PatientRestrictionsComponent, RestrictedPanelComponent, MessageThreadComponent, StubNotificationsComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule, SendLinkComponent, ActorSelectComponent],
    providers: [providePermissions('ADMIN'), provideCollection(true, true), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }), get queryParamMap() { return convertToParamMap(query); } } } }, provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientDetailComponent);
    el = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  /** The file asks only for ITS flags (GET /patients/{id}/duplicate-flags), never the clinic-wide list. */
  const isFlags = (url: string) => /\/patients\/\d+\/duplicate-flags$/.test(url);
  const flagPair = (id: number) => ({ id: 3, a: deskPatient({ id }), b: deskPatient({ id: 15, firstName: 'Marie-Ève' }), flaggedAt: '2026-10-14T13:00:00Z', flaggedByName: 'Dev Reception' });

  function flushAll(data: { followUps?: any[]; checkIns?: any[]; alerts?: any[]; appointments?: any[]; rules?: any[]; medical?: any; careTeam?: any[]; inbox?: any[]; patient?: any; flags?: any[] } = {}, file = true) {
    if (file) {
      http.expectOne(r => isFlags(r.url)).flush(data.flags ?? []);
      // the patient file loads once per visit (the medical call writes the "file viewed" audit row)
      http.expectOne(`${api}/patients/5/medical`).flush(data.medical ?? medical());
      http.expectOne(`${api}/patients/5/care-team`).flush(data.careTeam ?? []);
      http.expectOne(`${api}/messages/inbox`).flush(data.inbox ?? []);
    }
    http.expectOne(`${api}/patients/5`).flush(data.patient ?? JANE);
    http.expectOne(`${api}/patients/5/follow-ups`).flush(data.followUps ?? []);
    http.expectOne(`${api}/patients/5/check-ins`).flush(data.checkIns ?? []);
    http.expectOne(`${api}/patients/5/alerts`).flush(data.alerts ?? []);
    http.expectOne(`${api}/patients/5/appointments`).flush(data.appointments ?? []);
    // the form definition (thresholds, items) is requested once per definition id (then cached)
    http.match(`${api}/questionnaires/7`).forEach(r => r.flush({ id: 7, title: { fr: 'a', en: 'b' }, questionnaire: FULL_Q, rules: data.rules ?? [] }));
    fixture.detectChanges();
  }

  function init(data: Parameters<typeof flushAll>[0] = {}) {
    fixture.detectChanges();
    flushAll(data);
  }

  it('makes the five page calls plus the three file calls and the duplicate-flag lookup on init', () => {
    fixture.detectChanges();
    expect(http.match(() => true).length).toBe(9);
  });

  describe('a patient with only a first and a last name', () => {
    const MINIMAL = { id: 5, firstName: 'Zzz-Test', lastName: 'Seul', email: null, phone: null, gender: null, address: null, activeFollowUp: null, unresolvedAlertCount: 0 };

    it('renders the hero, the contact card and the tabs without an error, with « — » for what is missing', () => {
      init({ patient: MINIMAL, medical: medical({ dateOfBirth: null }) });
      expect(el.querySelector('.profile-hero h1')!.textContent).toContain('Zzz-Test Seul');
      const meta = el.querySelector('.profile-hero__meta')!;
      expect(meta.textContent!.trim()).toBe('');
      expect(meta.querySelector('a')).toBeNull();
      const values = Array.from(el.querySelectorAll('.demographics dd')).map(d => d.textContent!.trim());
      expect(values).toEqual(['—', '—']); // e-mail and phone; gender and address rows exist only when there is a value
      expect(el.textContent).not.toContain('null');
      expect(el.textContent).not.toContain('undefined');
    });

    it('shows a hero line without stray separators when only the e-mail exists', () => {
      init({ patient: { ...MINIMAL, email: 'zzz@example.com' }, medical: medical({ dateOfBirth: null }) });
      const meta = el.querySelector('.profile-hero__meta')!;
      expect(meta.textContent!.trim()).toBe('zzz@example.com');
      expect(meta.querySelector('a')!.getAttribute('href')).toBe('mailto:zzz@example.com');
    });

    it('shows no gender or address row when the server returned null for them (a field the clinic does not collect)', () => {
      init({ patient: MINIMAL, medical: medical({ dateOfBirth: null }) });
      expect(Array.from(el.querySelectorAll('.demographics dt')).map(d => d.textContent!.trim())).toEqual(['Email', 'Phone']);
    });

    it('shows the gender and address rows when there is a value', () => {
      init({ patient: { ...MINIMAL, gender: 'x', address: { city: 'Laval', state: null, zip: null } }, medical: medical({ dateOfBirth: null }) });
      const rows = Array.from(el.querySelectorAll('.demographics dd')).map(d => d.textContent!.trim());
      expect(rows).toEqual(['—', '—', 'X', 'Laval']);
    });

    it('shows only the city when there is no province, and the postal code after it', () => {
      init({ patient: { ...MINIMAL, address: { city: 'Laval', state: null, zip: 'H7A 1A1' } } });
      expect(el.querySelector('.profile-hero__meta')!.textContent).toContain('Laval');
      expect(el.querySelector('.profile-hero__meta')!.textContent).not.toContain(',');
      expect(Array.from(el.querySelectorAll('.demographics dd')).map(d => d.textContent!.trim())[2]).toBe('Laval H7A 1A1');
    });
  });

  describe('?edit=1', () => {
    it('opens the edit drawer once the file has loaded, then removes the parameter with replaceUrl', () => {
      query = { edit: '1' };
      const router = TestBed.inject(Router);
      const nav = spyOn(router, 'navigate').and.resolveTo(true);
      fixture.detectChanges();
      expect(el.querySelector('app-patient-edit')).toBeNull(); // not before the patient is there
      flushAll();
      expect(el.querySelector('app-patient-edit')).not.toBeNull();
      expect(nav).toHaveBeenCalledTimes(1);
      const [, extras] = nav.calls.mostRecent().args as [unknown[], { queryParams: Record<string, unknown>; replaceUrl: boolean; queryParamsHandling: string }];
      expect(extras.queryParams).toEqual({ edit: null });
      expect(extras.replaceUrl).toBeTrue();
      expect(extras.queryParamsHandling).toBe('merge');
      http.match(r => r.url.endsWith('/contact-preferences')).forEach(r => r.flush(contactPrefs()));
    });

    it('does not open the drawer without the parameter', () => {
      const nav = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      init();
      expect(el.querySelector('app-patient-edit')).toBeNull();
      expect(nav).not.toHaveBeenCalled();
    });
  });

  describe('duplicate flag', () => {
    it('shows « Possible duplicate flagged » when an open flag names the patient, and removes it with one click', () => {
      init({ flags: [flagPair(5)] });
      const chip = el.querySelector('.dup-flag')!;
      expect(chip.textContent).toContain('Possible duplicate flagged');
      expect(chip.querySelector('app-status-chip')).not.toBeNull();
      (chip.querySelector('#clear-duplicate-flag') as HTMLButtonElement).click();
      const post = http.expectOne(`${api}/patients/5/duplicate-flags/3/clear`);
      expect(post.request.method).toBe('POST');
      post.flush({});
      fixture.detectChanges();
      expect(el.querySelector('.dup-flag')).toBeNull();
    });

    it('shows nothing when the open flag is about two other patients', () => {
      init({ flags: [{ ...flagPair(8), b: deskPatient({ id: 9 }) }] });
      expect(el.querySelector('.dup-flag')).toBeNull();
    });

    it('keeps the chip and shows an error when the flag cannot be removed', () => {
      init({ flags: [flagPair(5)] });
      (el.querySelector('#clear-duplicate-flag') as HTMLButtonElement).click();
      http.expectOne(`${api}/patients/5/duplicate-flags/3/clear`).flush({ status: 409, error: 'INVALID_STATE', message: 'x', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();
      expect(el.querySelector('.dup-flag')).not.toBeNull();
      expect(el.querySelector('.error-message')).not.toBeNull();
    });

    it('does not fail the page when the flag lookup fails', () => {
      fixture.detectChanges();
      http.expectOne(r => isFlags(r.url)).flush('x', { status: 500, statusText: 'Server Error' });
      http.expectOne(`${api}/patients/5/medical`).flush(medical());
      http.expectOne(`${api}/patients/5/care-team`).flush([]);
      http.expectOne(`${api}/messages/inbox`).flush([]);
      http.expectOne(`${api}/patients/5`).flush(JANE);
      http.expectOne(`${api}/patients/5/follow-ups`).flush([]);
      http.expectOne(`${api}/patients/5/check-ins`).flush([]);
      http.expectOne(`${api}/patients/5/alerts`).flush([]);
      http.expectOne(`${api}/patients/5/appointments`).flush([]);
      fixture.detectChanges();
      expect(el.querySelector('.dup-flag')).toBeNull();
      expect(el.querySelector('.profile-hero h1')!.textContent).toContain('Jane Doe');
    });
  });

  it('renders patient demographics, empty states and a New appointment link', () => {
    init();
    expect(el.textContent).toContain('Jane Doe');
    expect(el.textContent).toContain('jane@example.com');
    expect(el.textContent).toContain('No check-ins yet.');
    expect(el.textContent).toContain('No alerts.');
    const link = Array.from(el.querySelectorAll('a')).find(a => a.textContent!.includes('New appointment'))!;
    expect(link.getAttribute('href')).toBe('/appointments/new?patientId=5');
  });

  it('shows "Patient not found." on 404', () => {
    fixture.detectChanges();
    http.expectOne(`${api}/patients/5`).flush({ error: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    http.match(() => true); // drop the other (cancelled) requests
    fixture.detectChanges();
    expect(el.textContent).toContain('Patient not found.');
  });

  it('shows the enroll form when there is no current follow-up, and a link after creating one', () => {
    init();
    expect(el.querySelector('app-follow-up-form')).not.toBeNull();
    const discharge = el.querySelector('#fu-discharge') as HTMLInputElement;
    expect(discharge.max).toBe(businessToday());
    (el.querySelector('app-follow-up-form form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const post = http.expectOne(`${api}/patients/5/follow-ups`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body.specialty).toBe('VISCERAL_SURGERY');
    expect(post.request.body.durationDays).toBe(7);
    post.flush({ followUp: followUp(), accessCode: code }, { status: 201, statusText: 'Created' });
    flushAll({ followUps: [followUp()] }, false);
    const input = el.querySelector('.access-link input') as HTMLInputElement;
    expect(input.value).toContain('/q/' + code);
    expect(accessLinkInputs(fixture)).toEqual([{ kind: 'followUp', targetId: followUp().id }]);
    expect(el.querySelector('app-follow-up-form')).toBeNull();
  });

  it('shows the enrollment form again for an EXPIRED follow-up', () => {
    init({ followUps: [followUp({ status: 'EXPIRED' })] });
    expect(el.querySelector('app-follow-up-form')).not.toBeNull();
    expect(el.querySelector('#regenerate-link')).toBeNull();
    expect(el.querySelector('#close-follow-up')).not.toBeNull();
  });

  it('shows the NO_ACTIVE_QUESTIONNAIRE and FOLLOW_UP_ALREADY_ACTIVE messages', () => {
    init();
    const submit = () => (el.querySelector('app-follow-up-form form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    submit();
    http.expectOne(`${api}/patients/5/follow-ups`).flush(
      { status: 409, error: 'NO_ACTIVE_QUESTIONNAIRE', message: '', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('No active questionnaire for this specialty.');
    submit();
    http.expectOne(`${api}/patients/5/follow-ups`).flush(
      { status: 409, error: 'FOLLOW_UP_ALREADY_ACTIVE', message: '', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('This patient already has an active follow-up.');
  });

  it('shows 400 field errors inline', () => {
    init();
    (el.querySelector('app-follow-up-form form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectOne(`${api}/patients/5/follow-ups`).flush(
      { status: 400, error: 'VALIDATION_FAILED', message: '', fieldErrors: { dischargeDate: 'must not be in the future' } },
      { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(el.querySelector('.field-error')!.textContent).toContain('Cannot be in the future.');
  });

  it('regenerate is confirm-guarded, and shows the new link', () => {
    init({ followUps: [followUp()] });
    expect(el.textContent).toContain('Visceral surgery');
    expect(el.textContent).toContain('https://aftercare.example/fhir/Questionnaire/followup-visceral-surgery|1');
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
    (el.querySelector('#regenerate-link') as HTMLButtonElement).click();
    expect(confirmSpy).toHaveBeenCalledWith('The previous link will stop working. Continue?');
    http.expectNone(`${api}/follow-ups/11/access-code`);

    confirmSpy.and.returnValue(true);
    (el.querySelector('#regenerate-link') as HTMLButtonElement).click();
    const req = http.expectOne(`${api}/follow-ups/11/access-code`);
    expect(req.request.method).toBe('POST');
    req.flush({ followUp: followUp(), accessCode: code });
    flushAll({ followUps: [followUp()] }, false);
    expect((el.querySelector('.access-link input') as HTMLInputElement).value).toContain('/q/' + code);
    expect(accessLinkInputs(fixture)).toEqual([{ kind: 'followUp', targetId: 11 }]);
  });

  it('PRIV-A-06: « Revoke link » is confirm-guarded, POSTs to the follow-up revoke endpoint and reports it', () => {
    init({ followUps: [followUp()] });
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
    (el.querySelector('#revoke-follow-up-link') as HTMLButtonElement).click();
    expect(confirmSpy).toHaveBeenCalledWith('The link will stop working at once. No new link will be sent.');
    http.expectNone(`${api}/follow-ups/11/access-code/revoke`);
    confirmSpy.and.returnValue(true);
    (el.querySelector('#revoke-follow-up-link') as HTMLButtonElement).click();
    const req = http.expectOne(`${api}/follow-ups/11/access-code/revoke`);
    expect(req.request.method).toBe('POST');
    req.flush({ revoked: 1 });
    fixture.detectChanges();
    expect(el.querySelector('#link-notice')!.textContent).toContain('Link revoked');
    expect(el.querySelector('.access-link')).toBeNull();
  });

  it('Copy link calls the clipboard', async () => {
    init({ followUps: [followUp()] });
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(true);
    (el.querySelector('#regenerate-link') as HTMLButtonElement).click();
    http.expectOne(`${api}/follow-ups/11/access-code`).flush({ followUp: followUp(), accessCode: code });
    flushAll({ followUps: [followUp()] }, false);
    expect(confirmSpy).toHaveBeenCalled();

    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    const copy = Array.from(el.querySelectorAll('.access-link button')).find(b => b.textContent!.includes('Copy link')) as HTMLButtonElement;
    copy.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(write).toHaveBeenCalledWith(jasmine.stringContaining('/q/' + code));
    expect(el.querySelector('.copy-message')!.textContent).toBe('Copied');
    http.expectOne(`${api}/follow-ups/11/access-code/copied`).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('close follow-up is confirm-guarded', () => {
    init({ followUps: [followUp()] });
    const confirmSpy = spyOn(window, 'confirm').and.returnValue(true);
    (el.querySelector('#close-follow-up') as HTMLButtonElement).click();
    expect(confirmSpy).toHaveBeenCalled();
    const req = http.expectOne(`${api}/follow-ups/11/close`);
    expect(req.request.method).toBe('POST');
    req.flush(followUp({ status: 'CLOSED' }));
    flushAll({ followUps: [followUp({ status: 'CLOSED' })] }, false);
    expect(el.querySelector('app-follow-up-form')).not.toBeNull();
  });

  it('expanding a check-in fetches its definition once and renders it read-only', () => {
    init({ followUps: [followUp()], checkIns: [checkIn(3), checkIn(2)] });
    expect(el.querySelector('dl.q-readonly')).toBeNull();
    const buttons = el.querySelectorAll<HTMLButtonElement>('.btn-toggle');
    buttons[0].click();
    fixture.detectChanges();
    http.expectNone(`${api}/questionnaires/7`); // already fetched (and cached) for the charts
    fixture.detectChanges();
    const dl = el.querySelector('dl.q-readonly')!;
    expect(dl.textContent).toContain('Pain level?');
    expect(dl.textContent).toContain('4');
    expect(el.querySelector('.answers-row input, .answers-row textarea')).toBeNull();

    // second check-in with the same definition: no further request
    buttons[1].click();
    fixture.detectChanges();
    http.expectNone(`${api}/questionnaires/7`);
    expect(el.querySelectorAll('dl.q-readonly').length).toBe(2);
  });

  it('renders alerts and appointments', () => {
    init({
      alerts: [alertDto()],
      appointments: [appointment({ status: 'READY' })]
    });
    expect(el.querySelector('app-alert-table')!.textContent).toContain('Severe pain reported (8/10)');
    expect(el.querySelector('app-alert-table .alert-row .chip__label')!.textContent).toBe('High');
    const apptLink = el.querySelector('.appointments ul a')!;
    expect(apptLink.getAttribute('href')).toBe('/appointments/4');
    expect(apptLink.textContent).toContain('08:30');
    expect(el.querySelector('.appointments .appt__date')!.textContent).toContain('Wed 14 Oct');
    expect(el.querySelector('.appointments .chip__label')!.textContent).toBe('Ready');
  });

  describe('patient file', () => {
    const tabs = () => Array.from(el.querySelectorAll<HTMLButtonElement>('.tabs .tab'));
    const flushLazy = () => http.match(() => true).forEach(r => r.flush(
      r.request.url.includes('/audit') ? { items: [], page: 0, size: 50, hasMore: false } : r.request.url.endsWith('/settings/clinic') ? CLINIC : []));

    it('shows the twelve tabs in order with counts only when above zero', () => {
      init({
        alerts: [alertDto()], appointments: [appointment()], checkIns: [checkIn(1)], followUps: [followUp()],
        inbox: [conversation({ patientId: 9, unreadCount: 4 }), conversation({ patientId: 5, unreadCount: 1 })]
      });
      expect(tabs().map(t => t.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
        'Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages 1', 'Check-ins 1', 'Alerts 1', 'Appointments 1', 'Communications', 'Access restrictions', 'Access log'
      ]);
      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    });

    it('takes the unread count from the inbox and never opens the thread (that would write an audit row)', () => {
      init({ inbox: [conversation({ patientId: 5, unreadCount: 3 })] });
      http.expectNone(r => r.url === `${api}/patients/5/messages`);
      expect(tabs()[5].textContent!.replace(/\s+/g, ' ').trim()).toBe('Messages 3');
    });

    it('shows no count on a tab with nothing to show', () => {
      init();
      expect(tabs().map(t => t.textContent!.trim())).toEqual([
        'Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages', 'Check-ins', 'Alerts', 'Appointments', 'Communications', 'Access restrictions', 'Access log'
      ]);
    });

    it('?tab=documents selects Documents and loads only that tab', () => {
      query = { tab: 'documents' };
      init();
      http.expectOne(`${api}/patients/5/documents`).flush([]);
      fixture.detectChanges();
      expect(tabs()[4].getAttribute('aria-selected')).toBe('true');
      expect(el.querySelector('#panel-documents')!.hasAttribute('hidden')).toBeFalse();
      expect(el.querySelector('#panel-timeline app-patient-timeline')).toBeNull(); // lazy: never opened
      expect(el.querySelector('#panel-audit app-patient-audit')).toBeNull();
    });

    it('arrow keys move between all twelve tabs', () => {
      init();
      const list = el.querySelector('.tabs') as HTMLElement;
      list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      fixture.detectChanges();
      expect(tabs()[11].getAttribute('aria-selected')).toBe('true');
      flushLazy(); // the opened tab loads its data
    });

    it('shows the age and date of birth in the hero meta', () => {
      init({ medical: medical({ dateOfBirth: '1980-05-20' }) });
      const meta = el.querySelector('.profile-hero__meta')!.textContent!;
      expect(meta).toMatch(/ \d+ y \(born 20 May 1980\)/);
    });

    it('omits the age when the date of birth is unknown', () => {
      init({ medical: medical({ dateOfBirth: null }) });
      expect(el.querySelector('.profile-hero__meta')!.textContent).not.toContain('born');
    });

    it('a severe allergy shows a critical chip with the glyph and the word, titled with every substance', () => {
      init({ medical: medical({ allergies: [
        { ...medical().allergies[0], substance: 'Penicillin' },
        { ...medical().allergies[0], id: 2, substance: 'Latex', severity: 'MILD' }] }) });
      const holder = el.querySelector('.allergy-chip') as HTMLElement;
      const chip = holder.querySelector('.chip--critical')!;
      expect(chip.querySelector('.chip__glyph')!.textContent).toBe('▲');
      expect(chip.querySelector('.chip__label')!.textContent).toBe('Allergy: Penicillin');
      expect(holder.getAttribute('title')).toBe('Penicillin, Latex');
    });

    it('non-severe allergies show a warning count; no allergies show no chip', () => {
      init({ medical: medical({ allergies: [{ ...medical().allergies[0], severity: 'MILD' }] }) });
      expect(el.querySelector('.allergy-chip .chip--warning .chip__label')!.textContent).toBe('Allergies: 1');
    });

    it('does not show an allergy chip when none are recorded', () => {
      init({ medical: medical({ allergies: [] }) });
      expect(el.querySelector('.allergy-chip')).toBeNull();
    });

    it('calls the medical endpoint once per visit, not on a reload', () => {
      init({ followUps: [followUp()] });
      fixture.componentInstance.reload();
      flushAll({ followUps: [followUp()] }, false); // would fail on an unexpected /medical call at verify()
      expect(http.match(r => r.url.endsWith('/medical')).length).toBe(0);
    });

    it('lists the care team on the overview with an Inactive chip, and Manage opens Contacts', () => {
      init({ careTeam: [careTeamMember(), careTeamMember({ assignmentId: 10, staffId: 2, displayName: 'Sam Doc', role: 'PHYSICIAN', active: false })] });
      const card = el.querySelector('.care-team-card')!;
      expect(card.querySelectorAll('.row').length).toBe(2);
      expect(card.textContent).toContain('Marie Nurse');
      expect(card.textContent).toContain('Nurse');
      expect(card.querySelectorAll('.chip--neutral').length).toBe(1);
      expect(card.querySelector('.chip--neutral')!.textContent).toContain('Inactive');
      (card.querySelector('.card__link') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
      flushLazy();
    });

    it('says so when no care team is assigned', () => {
      init();
      expect(el.querySelector('.care-team-card')!.textContent).toContain('No care team assigned.');
    });

    it('shows a retry banner inside the Medical tab when the medical call fails', () => {
      fixture.detectChanges();
      http.expectOne(r => /\/patients\/\d+\/duplicate-flags$/.test(r.url)).flush([]);
      http.expectOne(`${api}/patients/5/medical`).flush('x', { status: 500, statusText: 'Server Error' });
      http.expectOne(`${api}/patients/5/care-team`).flush([]);
      http.expectOne(`${api}/messages/inbox`).flush([]);
      flushAll({}, false);
      expect(el.querySelector('#panel-medical .banner--error')!.textContent).toContain('Could not load the medical information');
    });
  });

  describe('charts', () => {
    const fu = followUp({ dischargeDate: addDays(businessToday(), -5), endDate: addDays(businessToday(), 2) });

    it('a failed definition request is announced as "Alert threshold unavailable", not "No alert rule"', () => {
      spyOn(console, 'warn');
      fixture.detectChanges();
      http.expectOne(r => /\/patients\/\d+\/duplicate-flags$/.test(r.url)).flush([]);
      http.expectOne(`${api}/patients/5/medical`).flush(medical());
      http.expectOne(`${api}/patients/5/care-team`).flush([]);
      http.expectOne(`${api}/messages/inbox`).flush([]);
      http.expectOne(`${api}/patients/5`).flush(JANE);
      http.expectOne(`${api}/patients/5/follow-ups`).flush([fu]);
      http.expectOne(`${api}/patients/5/check-ins`).flush([]);
      http.expectOne(`${api}/patients/5/alerts`).flush([]);
      http.expectOne(`${api}/patients/5/appointments`).flush([]);
      fixture.detectChanges();
      expect(el.querySelector('.trend__caption')!.textContent).toContain('Loading alert threshold');
      http.expectOne(`${api}/questionnaires/7`).flush('boom', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(el.querySelector('.trend__caption')!.textContent).toContain('Alert threshold unavailable');
      expect(el.querySelector('.trend__caption')!.textContent).not.toContain('No alert rule');
    });

    it('a CLOSED follow-up draws no missed stubs after its closure day', () => {
      const closed = { ...fu, status: 'CLOSED' as const, closedAt: addDays(businessToday(), -3) + 'T15:00:00Z' }; // day 2
      init({ followUps: [closed] });
      const missedDays = Array.from(el.querySelectorAll('.trends-card .bc-bar--miss')).length;
      expect(missedDays).toBeLessThanOrEqual(2); // days 1 and 2 only
      expect(el.querySelectorAll('.trends-card .bc-bar--miss').length).toBeGreaterThan(0);
    });
  });
});

describe('PatientDetailComponent by access role', () => {
  const api = environment.apiUrl;
  const today = businessToday();
  let fixture: ComponentFixture<PatientDetailComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let query: Record<string, string> = {};
  let queryParams$ = new BehaviorSubject(convertToParamMap({}));

  const TABS: Record<AccessRole, string[]> = {
    ADMIN: ['Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages', 'Check-ins', 'Alerts', 'Appointments', 'Communications', 'Access restrictions', 'Access log'],
    PHYSICIAN: ['Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages', 'Check-ins', 'Alerts', 'Appointments', 'Communications'],
    NURSE: ['Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages', 'Check-ins', 'Alerts', 'Appointments', 'Communications'],
    RECEPTION: ['Overview', 'Contacts', 'Appointments']
  };

  async function mount(role: AccessRole, q: Record<string, string> = {}, over: Parameters<typeof providePermissions>[1] = {}) {
    query = q;
    queryParams$ = new BehaviorSubject(convertToParamMap(q));
    await TestBed.configureTestingModule({
    declarations: [PatientDetailComponent, FollowUpFormComponent, AccessLinkComponent, AlertTableComponent,
        QuestionnaireFormComponent, PatientMedicalComponent, PatientContactsComponent, PatientTimelineComponent, PatientDocumentsComponent,
        PatientAuditComponent, PatientEditComponent, PatientDestroyComponent, PatientExportComponent, RegisterFieldsComponent, PatientCommunicationsComponent, PatientRestrictionsComponent, RestrictedPanelComponent, MessageThreadComponent, StubNotificationsComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule, SendLinkComponent, ActorSelectComponent],
    providers: [providePermissions(role, over), provideCollection(true, true), { provide: HTTP_INTERCEPTORS, useClass: ForbiddenInterceptor, multi: true }, { provide: ActivatedRoute, useValue: { queryParamMap: queryParams$.asObservable(), snapshot: { paramMap: convertToParamMap({ id: '5' }), get queryParamMap() { return convertToParamMap(query); } } } }, provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientDetailComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }
  afterEach(() => {
    // tabs opened by a test load their own data (contacts, access log): answer it so verify() checks the rest
    http.match(() => true).forEach(r => r.flush(r.request.url.includes('/audit') ? { items: [], page: 0, size: 50, hasMore: false } : []));
    http.verify();
  });

  /** Answers the calls a clinical member makes. */
  function flushClinical(data: { followUps?: object[]; alerts?: object[]; appointments?: object[]; careTeam?: object[] } = {}) {
    http.expectOne(r => /\/patients\/\d+\/duplicate-flags$/.test(r.url)).flush([]);
    http.expectOne(`${api}/patients/5/medical`).flush(medical());
    http.expectOne(`${api}/patients/5/care-team`).flush(data.careTeam ?? []);
    http.expectOne(`${api}/messages/inbox`).flush([]);
    http.expectOne(`${api}/patients/5`).flush(JANE);
    http.expectOne(`${api}/patients/5/follow-ups`).flush(data.followUps ?? []);
    http.expectOne(`${api}/patients/5/check-ins`).flush([]);
    http.expectOne(`${api}/patients/5/alerts`).flush(data.alerts ?? []);
    http.expectOne(`${api}/patients/5/appointments`).flush(data.appointments ?? []);
    http.match(`${api}/questionnaires/7`).forEach(r => r.flush({ id: 7, title: { fr: 'a', en: 'b' }, questionnaire: FULL_Q, rules: [] }));
    fixture.detectChanges();
  }

  /** Answers the calls reception makes: the patient, the care team, the schedule and the contact preferences. */
  function flushReception(data: { appointments?: object[]; careTeam?: object[]; prefs?: object } = {}) {
    http.expectOne(r => /\/patients\/\d+\/duplicate-flags$/.test(r.url)).flush([]);
    http.expectOne(`${api}/patients/5`).flush({ ...JANE, activeFollowUp: null, unresolvedAlertCount: null });
    http.expectOne(`${api}/patients/5/care-team`).flush(data.careTeam ?? []);
    http.expectOne(`${api}/patients/5/appointments`).flush(data.appointments ?? []);
    http.expectOne(`${api}/patients/5/contact-preferences`).flush(data.prefs ?? contactPrefs());
    fixture.detectChanges();
  }

  const tabs = () => Array.from(el.querySelectorAll('[role=tab]')).map(t => t.textContent!.replace(/\s+/g, ' ').trim());
  const selected = () => el.querySelector('[role=tab][aria-selected=true]')!.textContent!.trim();
  const key = (k: string) => {
    el.querySelector('[role=tablist]')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    fixture.detectChanges();
  };

  for (const role of ['ADMIN', 'PHYSICIAN', 'NURSE', 'RECEPTION'] as AccessRole[]) {
    it(`${role} sees exactly these tabs: ${TABS[role].join(', ')}`, async () => {
      await mount(role);
      role === 'RECEPTION' ? flushReception() : flushClinical();
      expect(tabs()).toEqual(TABS[role]);
      expect(el.querySelectorAll('[role=tabpanel]').length).toBe(TABS[role].length);
    });
  }

  describe('export the file (PRIV-A-11)', () => {
    for (const role of ['ADMIN', 'PHYSICIAN', 'NURSE', 'RECEPTION'] as AccessRole[]) {
      const can = role !== 'RECEPTION';
      it(`${role}: « Export file… » is ${can ? 'shown' : 'hidden'} and nothing is requested before it is opened`, async () => {
        await mount(role);
        role === 'RECEPTION' ? flushReception() : flushClinical();
        expect(el.querySelector('.export-file') !== null).toBe(can);
        expect(el.querySelector('app-patient-export')).toBeNull();
        expect(http.match(r => r.url.includes('/export')).length).toBe(0);
      });
    }

    it('the button opens the panel and Escape closes it, focus back on the button', async () => {
      await mount('NURSE');
      flushClinical();
      const btn = el.querySelector('.export-file') as HTMLButtonElement;
      expect(btn.textContent).toContain('Export file…');
      btn.click();
      fixture.detectChanges();
      expect(el.querySelector('app-patient-export .patient-export')).not.toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(el.querySelector('app-patient-export')).toBeNull();
      expect(document.activeElement).toBe(btn);
    });
  });

  describe('destroy the file (PRIV-A-10)', () => {
    for (const role of ['ADMIN', 'PHYSICIAN', 'NURSE', 'RECEPTION'] as AccessRole[]) {
      const can = role === 'ADMIN';
      it(`${role}: « Destroy file… » is ${can ? 'shown' : 'hidden'} and nothing is requested before it is opened`, async () => {
        await mount(role);
        role === 'RECEPTION' ? flushReception() : flushClinical();
        expect(el.querySelector('.destroy-file') !== null).toBe(can);
        expect(el.querySelector('app-patient-destroy')).toBeNull();
        expect(http.match(r => r.url.includes('destruction')).length).toBe(0);
      });
    }

    it('ADMIN: the button opens the panel, which asks for the preview', async () => {
      await mount('ADMIN');
      flushClinical();
      expect(el.querySelector('.destroy-file')!.textContent).toContain('Destroy file…');
      (el.querySelector('.destroy-file') as HTMLButtonElement).click();
      fixture.detectChanges();
      http.expectOne(`${api}/patients/5/destruction-preview`).flush({ patientId: 5, counts: {}, openItems: { activeFollowUps: 0, futureAppointments: 0 } });
      fixture.detectChanges();
      expect(el.querySelector('app-patient-destroy .patient-destroy')).not.toBeNull();
    });
  });

  describe('communications tab (PRIV-A-25)', () => {
    it('NURSE: the tab exists, its content is created only after the first open, and opening it loads the register once', async () => {
      await mount('NURSE');
      flushClinical();
      expect(el.querySelector('#tab-communications')).not.toBeNull();
      expect(el.querySelector('app-patient-communications')).toBeNull();
      expect(http.match(`${api}/patients/5/communications`).length).toBe(0);
      (el.querySelector('#tab-communications') as HTMLButtonElement).click();
      fixture.detectChanges();
      http.expectOne(`${api}/patients/5/communications`).flush([]);
      fixture.detectChanges();
      expect(el.querySelector('#panel-communications app-patient-communications')).not.toBeNull();
      expect(selected()).toBe('Communications');
    });

    it('RECEPTION (no CLINICAL_READ): no tab, no panel and no request, and a ?tab=communications deep link falls back to Overview', async () => {
      await mount('RECEPTION', { tab: 'communications' });
      flushReception();
      expect(el.querySelector('#tab-communications')).toBeNull();
      expect(el.querySelector('#panel-communications')).toBeNull();
      expect(el.querySelector('app-patient-communications')).toBeNull();
      expect(http.match(`${api}/patients/5/communications`).length).toBe(0);
      expect(selected()).toBe('Overview');
    });
  });

  describe('access restrictions (PRIV-A-07)', () => {
    const restricted = (overridable: boolean) => ({
      status: 403, error: 'RESTRICTED', message: 'Access to this file is restricted at the patient\'s request', fieldErrors: {},
      details: { sections: ['ALL'], overridable }
    });
    /** Every read of the file is refused, as the API does for a restricted caller. */
    function refuseAll(body: object) {
      http.match(() => true).forEach(r => { if (!r.cancelled) { r.flush(body, { status: 403, statusText: 'Forbidden' }); } });
      fixture.detectChanges();
    }

    it('ADMIN: the tab exists, its card is created only after the first open', async () => {
      await mount('ADMIN');
      flushClinical();
      expect(el.querySelector('#tab-restrictions')).not.toBeNull();
      expect(el.querySelector('app-patient-restrictions')).toBeNull();
      (el.querySelector('#tab-restrictions') as HTMLButtonElement).click();
      fixture.detectChanges();
      http.expectOne(`${api}/patients/5/restrictions`).flush([]);
      fixture.detectChanges();
      expect(el.querySelector('#panel-restrictions app-patient-restrictions')).not.toBeNull();
    });

    it('NURSE without RESTRICTION_MANAGE: no tab, no panel, no request, and a deep link falls back to Overview', async () => {
      await mount('NURSE', { tab: 'restrictions' });
      flushClinical();
      expect(el.querySelector('#tab-restrictions')).toBeNull();
      expect(el.querySelector('#panel-restrictions')).toBeNull();
      expect(http.match(`${api}/patients/5/restrictions`).length).toBe(0);
      expect(selected()).toBe('Overview');
    });

    it('a privacy officer who is a NURSE (additive RESTRICTION_MANAGE) gets the tab', async () => {
      await mount('NURSE', {}, { permissions: [...ROLE_PERMISSIONS.NURSE, 'RESTRICTION_MANAGE'] });
      flushClinical();
      expect(el.querySelector('#tab-restrictions')).not.toBeNull();
    });

    it('a 403 RESTRICTED shows the neutral panel (ℹ and words) with the emergency button when overridable', async () => {
      await mount('NURSE');
      refuseAll(restricted(true));
      const panel = el.querySelector('app-restricted-panel')!;
      expect(panel).not.toBeNull();
      expect(panel.textContent).toContain('Access restricted at the patient\'s request');
      expect(panel.querySelector('.banner__glyph')!.textContent).toBe('ℹ');
      expect(panel.querySelector('.banner--error')).toBeNull();
      expect(panel.querySelector('.restricted-override')!.textContent).toContain('Emergency access (s. 7 para. 2)');
      expect(el.querySelector('.error-message')).toBeNull();
    });

    it('a 403 RESTRICTED that is not overridable shows the panel without the emergency button', async () => {
      await mount('NURSE');
      refuseAll(restricted(false));
      expect(el.querySelector('app-restricted-panel')).not.toBeNull();
      expect(el.querySelector('.restricted-override')).toBeNull();
    });

    it('a plain 403 FORBIDDEN is not the restricted panel', async () => {
      await mount('NURSE');
      refuseAll({ status: 403, error: 'FORBIDDEN', message: 'x', fieldErrors: {} });
      expect(el.querySelector('app-restricted-panel')).toBeNull();
    });

    /** Only ONE tab is refused (a section-only restriction): the rest of the file loads normally. */
    const refuseTab = async (tab: string, urlPart: string) => {
      await mount('NURSE');
      flushClinical();
      (el.querySelector(`#tab-${tab}`) as HTMLButtonElement).click();
      fixture.detectChanges();
      http.match(r => r.url.includes(urlPart)).forEach(r => r.flush(restricted(true), { status: 403, statusText: 'Forbidden' }));
      await settle();
    };

    it('a section-only restriction on MESSAGES shows the neutral panel with the emergency button, not only the tab error', async () => {
      await refuseTab('messages', '/patients/5/messages');
      expect(el.querySelector('app-restricted-panel .restricted-override')).not.toBeNull();
      expect(el.querySelector('.profile-hero')).not.toBeNull(); // the file itself stays open
    });

    it('a section-only restriction on DOCUMENTS shows the panel too', async () => {
      await refuseTab('documents', '/patients/5/documents');
      expect(el.querySelector('app-restricted-panel')!.textContent).toContain('Access restricted at the patient\'s request');
    });

    it('a RESTRICTED answer about another patient does not show this file\'s panel', async () => {
      await mount('NURSE');
      flushClinical();
      TestBed.inject(RestrictionSignalService).restricted$.next({ patientId: 99, state: { sections: ['ALL'], overridable: true } });
      fixture.detectChanges();
      expect(el.querySelector('app-restricted-panel')).toBeNull();
    });

    const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    it('the emergency dialog needs both confirmations, then posts, says it is done and reads the file again', async () => {
      await mount('NURSE');
      refuseAll(restricted(true));
      (el.querySelector('.restricted-override') as HTMLButtonElement).click();
      await settle();
      const submit = () => el.querySelector('.restricted-submit') as HTMLButtonElement;
      expect(el.querySelector('[role=dialog]')).not.toBeNull();
      expect(submit().disabled).toBeTrue();
      (el.querySelector('#override-life') as HTMLInputElement).click();
      await settle();
      expect(submit().disabled).toBeTrue();
      (el.querySelector('#override-consent') as HTMLInputElement).click();
      await settle();
      expect(submit().disabled).toBeFalse();
      submit().click();
      const req = http.expectOne(`${api}/patients/5/restriction-override`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ reason: 'LIFE_OR_INTEGRITY_AT_RISK', consentNotObtainableInTime: true });
      req.flush(null);
      fixture.detectChanges();
      expect(el.querySelector('app-restricted-panel')).toBeNull();
      expect(el.querySelector('.restrict-notice')!.textContent).toContain('Emergency access granted for 60 minutes');
      flushClinical();
      expect(el.querySelector('.profile-hero')).not.toBeNull();
    });
  });

  describe('RECEPTION', () => {
    it('makes no clinical request: no medical, follow-ups, check-ins, alerts or inbox', async () => {
      await mount('RECEPTION');
      const clinical = [`${api}/patients/5/medical`, `${api}/patients/5/follow-ups`, `${api}/patients/5/check-ins`, `${api}/patients/5/alerts`, `${api}/messages/inbox`];
      for (const u of clinical) {
        expect(http.match(u).length).withContext(u).toBe(0);
      }
      expect(http.match(r => r.url.startsWith(`${api}/questionnaires`)).length).toBe(0);
      flushReception();
    });

    it('a ?tab=medical deep link falls back to Overview', async () => {
      await mount('RECEPTION', { tab: 'medical' });
      flushReception();
      expect(selected()).toBe('Overview');
      expect(el.querySelector('app-patient-medical')).toBeNull();
    });

    it('a ?tab=contacts deep link opens Contacts', async () => {
      await mount('RECEPTION', { tab: 'contacts' });
      flushReception();
      expect(selected()).toBe('Contacts');
    });

    it('arrow keys, Home and End move over the three visible tabs only', async () => {
      await mount('RECEPTION');
      flushReception();
      key('ArrowRight');
      expect(selected()).toBe('Contacts');
      key('ArrowRight');
      expect(selected()).toBe('Appointments');
      key('ArrowRight');
      expect(selected()).toBe('Overview');
      key('ArrowLeft');
      expect(selected()).toBe('Appointments');
      key('Home');
      expect(selected()).toBe('Overview');
      key('End');
      expect(selected()).toBe('Appointments');
    });

    it('the overview shows demographics, the care team read-only, upcoming appointments and the reminders line', async () => {
      await mount('RECEPTION');
      flushReception({
        careTeam: [careTeamMember()],
        appointments: [appointment({ id: 4, scheduledAt: addDays(today, 2) + 'T09:00:00' }), appointment({ id: 5, scheduledAt: addDays(today, -2) + 'T09:00:00', status: 'COMPLETED' })],
        prefs: contactPrefs({ contactConsent: 'GRANTED', preferredChannel: 'SMS', effectiveLanguage: 'FR' })
      });
      expect(el.querySelector('.demographics')!.textContent).toContain('jane@example.com');
      expect(el.querySelector('.care-team-card')!.textContent).toContain('Marie Nurse');
      expect(el.querySelector('.care-team-card .card__link')).toBeNull(); // "Manage" needs CLINICAL_WRITE
      expect(Array.from(el.querySelectorAll('.upcoming-card .row')).length).toBe(1);
      expect(el.querySelector('.notif-summary__line')!.textContent).toBe('Reminders: consent granted, SMS, French');
      (el.querySelector('.notif-summary .card__link') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(selected()).toBe('Contacts');
    });

    it('switches tab when ?tab= changes after init, and ignores tabs it may not show', async () => {
      await mount('RECEPTION');
      flushReception();
      expect(selected()).toBe('Overview');
      queryParams$.next(convertToParamMap({ tab: 'contacts' }));
      fixture.detectChanges();
      expect(selected()).toBe('Contacts');
      queryParams$.next(convertToParamMap({ tab: 'medical' }));
      fixture.detectChanges();
      expect(selected()).toBe('Contacts');
    });

    it('uses a single-column overview and updates the reminders line when the preferences are saved', async () => {
      await mount('RECEPTION');
      flushReception({ prefs: contactPrefs({ contactConsent: 'UNKNOWN', preferredChannel: 'EMAIL', effectiveLanguage: 'EN' }) });
      expect(el.querySelector('.overview-grid')!.classList).toContain('overview-grid--single');
      expect(el.querySelectorAll('.overview-grid > .stack-20').length).toBe(1);
      expect(el.querySelector('.notif-summary__line')!.textContent).toBe('Reminders: consent not recorded, email, English');
      (queryParams$ as BehaviorSubject<any>).next(convertToParamMap({ tab: 'contacts' }));
      fixture.detectChanges();
      const stub = fixture.debugElement.query(By.directive(StubNotificationsComponent)).componentInstance as StubNotificationsComponent;
      stub.saved.emit(contactPrefs({ contactConsent: 'GRANTED', preferredChannel: 'SMS', effectiveLanguage: 'FR' }));
      fixture.detectChanges();
      expect(el.querySelector('.notif-summary__line')!.textContent).toBe('Reminders: consent granted, SMS, French');
    });

    it('hides the trends, recent alerts, follow-up card, allergy chip and the clinical summary tiles', async () => {
      await mount('RECEPTION');
      flushReception();
      for (const sel of ['.trends-card', '.recent-alerts', '.follow-up-card', '.allergy-chip', '#regenerate-link', '#revoke-follow-up-link', '#close-follow-up', 'app-follow-up-form', 'app-send-link', '.profile-hero .chip']) {
        expect(el.querySelector(sel)).withContext(sel).toBeNull();
      }
      expect(el.querySelectorAll('.kpis--summary .kpi').length).toBe(1); // next appointment only
      expect(el.querySelector('.kpis--summary')!.textContent).toContain('Next appointment');
    });

    it('keeps New appointment (APPOINTMENT_WRITE)', async () => {
      await mount('RECEPTION');
      flushReception();
      expect(Array.from(el.querySelectorAll('a')).some(a => a.textContent!.includes('New appointment'))).toBeTrue();
    });

    it('the notifications line stays out when the preferences cannot be loaded', async () => {
      await mount('RECEPTION');
      http.expectOne(`${api}/patients/5`).flush(JANE);
      http.expectOne(`${api}/patients/5/care-team`).flush([]);
      http.expectOne(`${api}/patients/5/appointments`).flush([]);
      http.expectOne(`${api}/patients/5/contact-preferences`).flush('x', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
      expect(el.querySelector('.notif-summary')).toBeNull();
    });
  });

  describe('clinical members', () => {
    it('NURSE: a ?tab=audit deep link falls back to Overview', async () => {
      await mount('NURSE', { tab: 'audit' });
      flushClinical();
      expect(selected()).toBe('Overview');
    });

    it('NURSE: arrow keys wrap over the ten visible tabs (no Access log)', async () => {
      await mount('NURSE');
      flushClinical();
      key('End');
      expect(selected()).toBe('Communications');
      http.expectOne(`${api}/patients/5/communications`).flush([]);
      key('ArrowRight');
      expect(selected()).toBe('Overview');
      key('ArrowLeft');
      expect(selected()).toBe('Communications');
    });

    it('ADMIN: End reaches the Access log', async () => {
      await mount('ADMIN');
      flushClinical();
      key('End');
      expect(selected()).toBe('Access log');
    });

    it('NURSE sees Regenerate, Close, Send link and the enroll form where they apply', async () => {
      await mount('NURSE');
      flushClinical({ followUps: [followUp()] });
      expect(el.querySelector('#regenerate-link')).not.toBeNull();
      expect(el.querySelector('#close-follow-up')).not.toBeNull();
      const send = el.querySelector('.follow-up-card app-send-link')!;
      expect(send.querySelector('.send-link__btn')!.textContent).toContain('Send link');
      expect(el.querySelector('app-follow-up-form')).toBeNull();
    });

    it('no Send link on an EXPIRED follow-up, which offers enrolment again', async () => {
      await mount('NURSE');
      flushClinical({ followUps: [followUp({ status: 'EXPIRED' })] });
      expect(el.querySelector('app-send-link')).toBeNull();
      expect(el.querySelector('#regenerate-link')).toBeNull();
      expect(el.querySelector('app-follow-up-form')).not.toBeNull();
    });

    it('Send link opens the channel menu from the follow-up card (preferences load on click)', async () => {
      await mount('NURSE');
      flushClinical({ followUps: [followUp()] });
      (el.querySelector('.follow-up-card .send-link__btn') as HTMLButtonElement).click();
      http.expectOne(`${api}/patients/5/contact-preferences`).flush(contactPrefs({ preferredChannel: 'SMS' }));
      fixture.detectChanges();
      expect(Array.from(el.querySelectorAll('.send-link__item')).map(i => i.textContent!.trim())).toEqual(['By SMS (preferred)', 'By email']);
    });

    it('hides the write buttons from a member who can read but not write clinically', async () => {
      await mount('NURSE', {}, { permissions: ['PATIENT_READ', 'CLINICAL_READ', 'APPOINTMENT_READ'] });
      flushClinical({ followUps: [followUp()], careTeam: [careTeamMember()] });
      for (const sel of ['#regenerate-link', '#revoke-follow-up-link', '#close-follow-up', 'app-send-link', 'app-follow-up-form', '.care-team-card .card__link', '.profile-hero a.btn--accent']) {
        expect(el.querySelector(sel)).withContext(sel).toBeNull();
      }
      expect(tabs()).toEqual(['Overview', 'Medical', 'Contacts', 'Timeline', 'Documents', 'Messages', 'Check-ins', 'Alerts', 'Appointments', 'Communications']);
    });

    it('renders a missed check-in alert in Recent alerts without a question or answer value', async () => {
      await mount('NURSE');
      flushClinical({ alerts: [missedAlert({ missedDate: '2026-10-13' }), alertDto({ id: 3, questionLabel: 'Pain level?', answerValue: '8' })] });
      const lines = Array.from(el.querySelectorAll('.recent-alerts .alert-line')).map(l => l.textContent!.replace(/\s+/g, ' ').trim());
      expect(lines[0]).toContain('Missed check-in');
      expect(lines[0]).toContain('Answer —');
      expect(lines[0]).toContain('13 Oct');
      expect(lines[1]).toContain('Pain level?');
      expect(lines[1]).toContain('Answer 8');
    });

    describe('edit details', () => {
      it('RECEPTION sees the action in the header, the overview card and the Contacts tab', async () => {
        await mount('RECEPTION', { tab: 'contacts' });
        flushReception();
        expect(el.querySelector('.profile-hero .edit-details')).not.toBeNull();
        expect(el.querySelector('.demographics .edit-details-card')).not.toBeNull();
        expect(el.querySelector('app-patient-contacts .edit-details-contacts')).not.toBeNull();
      });

      it('is hidden from a member without PATIENT_WRITE', async () => {
        await mount('NURSE', { tab: 'contacts' }, { permissions: ['PATIENT_READ', 'CLINICAL_READ', 'APPOINTMENT_READ'] });
        flushClinical();
        expect(el.querySelector('.edit-details')).toBeNull();
        expect(el.querySelector('.edit-details-card')).toBeNull();
        expect(el.querySelector('.edit-details-contacts')).toBeNull();
      });

      it('saves a city change, refreshes the header and the preferences, and shows no consent notice', async () => {
        await mount('RECEPTION');
        flushReception();
        const trigger = el.querySelector('.profile-hero .edit-details') as HTMLButtonElement;
        trigger.click();
        fixture.detectChanges();
        http.expectOne(`${api}/patients/5/contact-preferences`).flush(contactPrefs({ contactConsent: 'GRANTED' }));
        fixture.detectChanges();
        await fixture.whenStable(); // ngModel writes the initial values asynchronously
        expect(el.querySelector('.consent-notice')).toBeNull();
        const city = el.querySelector('#edit-city') as HTMLInputElement;
        city.value = 'Laval';
        city.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(el.querySelector('.consent-notice')).toBeNull();
        (el.querySelector('app-patient-edit form') as HTMLFormElement).dispatchEvent(new Event('submit'));
        const put = http.expectOne(`${api}/patients/5`);
        expect(put.request.method).toBe('PUT');
        expect(put.request.body.address.city).toBe('Laval');
        put.flush({ ...put.request.body });
        http.expectOne(`${api}/patients/5/contact-preferences`).flush(contactPrefs({ contactConsent: 'GRANTED' }));
        fixture.detectChanges();
        await fixture.whenStable(); // ngModel writes the initial values asynchronously
        expect(el.querySelector('app-patient-edit')).toBeNull();
        expect(el.querySelector('.profile-hero__meta')!.textContent).toContain('Laval, IL');
        expect(el.querySelector('.edit-notice')!.textContent).toContain('Details updated.');
        expect(document.activeElement).toBe(trigger);
      });

      it('after changing the email under GRANTED consent, reports the reset consent', async () => {
        await mount('RECEPTION');
        flushReception();
        (el.querySelector('.profile-hero .edit-details') as HTMLButtonElement).click();
        fixture.detectChanges();
        http.expectOne(`${api}/patients/5/contact-preferences`).flush(contactPrefs({ contactConsent: 'GRANTED' }));
        fixture.detectChanges();
        await fixture.whenStable(); // ngModel writes the initial values asynchronously
        const email = el.querySelector('#edit-email') as HTMLInputElement;
        email.value = 'jane.new@example.com';
        email.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(el.querySelector('.consent-notice')).not.toBeNull();
        (el.querySelector('app-patient-edit form') as HTMLFormElement).dispatchEvent(new Event('submit'));
        const put = http.expectOne(`${api}/patients/5`);
        put.flush({ ...put.request.body });
        http.expectOne(`${api}/patients/5/contact-preferences`).flush(contactPrefs({ contactConsent: 'UNKNOWN' }));
        fixture.detectChanges();
        expect(el.querySelector('.edit-notice')!.textContent).toContain('Reminder consent: not recorded.');
        expect(el.textContent).toContain('jane.new@example.com');
      });
    });
  });
});
