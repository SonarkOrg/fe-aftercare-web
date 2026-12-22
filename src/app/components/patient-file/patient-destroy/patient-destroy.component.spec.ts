import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { DestructionPreview } from '../../../models/patient-destruction.model';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { PatientDestroyComponent } from './patient-destroy.component';

const ZERO = { followUps: 0, checkIns: 0, alerts: 0, appointments: 0, intakes: 0, notes: 0, medicalItems: 0, documents: 0, messages: 0, contacts: 0, careTeam: 0, notifications: 0, accessLinks: 0, duplicateFlags: 0, restrictions: 0, communications: 0 };
const preview = (counts: object = {}, open = { activeFollowUps: 0, futureAppointments: 0 }): DestructionPreview => ({ patientId: 5, counts: { ...ZERO, ...counts }, openItems: open });

describe('PatientDestroyComponent (PRIV-A-10)', () => {
  const api = environment.apiUrl;
  let fixture: ComponentFixture<PatientDestroyComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule],
      declarations: [PatientDestroyComponent, ...SHARED_DECLARATIONS],
      providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientDestroyComponent);
    fixture.componentInstance.patientId = 5;
    el = fixture.nativeElement;
  });
  afterEach(() => http.verify());

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  async function open(p: DestructionPreview = preview({ notes: 3, documents: 2 })) {
    await settle();
    http.expectOne(`${api}/patients/5/destruction-preview`).flush(p);
    await settle();
  }
  async function toStep2() {
    q<HTMLButtonElement>('.destroy-next').click();
    await settle();
  }
  const fill = async (reason: string, name: string) => {
    const sel = q<HTMLSelectElement>('#destroy-reason');
    sel.value = reason;
    sel.dispatchEvent(new Event('change'));
    const inp = q<HTMLInputElement>('#destroy-name');
    inp.value = name;
    inp.dispatchEvent(new Event('input'));
    await settle();
  };
  const confirm = () => q<HTMLButtonElement>('.destroy-confirm');

  it('step 1 lists only the non-zero counts with their labels, and goes on to step 2', async () => {
    await open(preview({ notes: 3, documents: 2, communications: 1 }));
    const rows = Array.from(el.querySelectorAll('.destroy-counts dt')).map(dt => dt.textContent!.trim());
    expect(rows).toEqual(['Notes', 'Documents', 'Communication register entries']);
    expect(Array.from(el.querySelectorAll('.destroy-counts dd')).map(d => d.textContent!.trim())).toEqual(['3', '2', '1']);
    expect(q('.destroy-open-care')).toBeNull();
    await toStep2();
    expect(q('#destroy-reason')).not.toBeNull();
    expect(q('.destroy-warning').textContent).toContain('All content will be deleted and cannot be recovered. Backups keep it until they rotate out.');
  });

  it('open care: shows the message and the open counts, and offers no step 2', async () => {
    await open(preview({ followUps: 1 }, { activeFollowUps: 1, futureAppointments: 2 }));
    expect(q('.destroy-open-care').textContent).toContain('Close the active follow-up and future appointments first.');
    expect(q('.destroy-open-care').textContent).toContain('Active follow-ups: 1. Future appointments: 2.');
    expect(q('.destroy-next')).toBeNull();
  });

  it('the red confirm button stays disabled until a reason AND the last name are filled, then sends exactly one POST', async () => {
    await open();
    await toStep2();
    expect(confirm().disabled).toBeTrue();
    expect(confirm().classList).toContain('btn--danger');
    await fill('PATIENT_REQUEST', '');
    expect(confirm().disabled).toBeTrue();
    await fill('', 'Zzz-Test');
    expect(confirm().disabled).toBeTrue();
    await fill('PATIENT_REQUEST', 'Zzz-Test');
    expect(confirm().disabled).toBeFalse();
    confirm().click();
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    await settle();
    const r = http.expectOne(`${api}/patients/5/destroy`); // a second POST would make expectOne throw
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ reason: 'PATIENT_REQUEST', confirmLastName: 'Zzz-Test' });
    expect(confirm().disabled).toBeTrue(); // busy: no double submit
    r.flush({ destructionId: 9, destroyedAt: '2026-12-14T15:00:00Z', counts: ZERO });
    await settle();
    expect(q('.destroy-done').textContent).toContain('File destroyed on');
  });

  it('on success shows the done message and « Patients » navigates to the list', async () => {
    const router = TestBed.inject(Router);
    const nav = spyOn(router, 'navigate').and.resolveTo(true);
    await open();
    await toStep2();
    await fill('CREATED_IN_ERROR', 'Zzz-Test');
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    await settle();
    http.expectOne(`${api}/patients/5/destroy`).flush({ destructionId: 9, destroyedAt: '2026-12-14T15:00:00Z', counts: ZERO });
    await settle();
    expect(nav).not.toHaveBeenCalled();
    q<HTMLButtonElement>('.destroy-leave').click();
    expect(nav).toHaveBeenCalledOnceWith(['/patients']);
  });

  it('409 PATIENT_HAS_OPEN_CARE shows the open-care message', async () => {
    await open();
    await toStep2();
    await fill('PATIENT_REQUEST', 'Zzz-Test');
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    await settle();
    http.expectOne(`${api}/patients/5/destroy`).flush({ status: 409, error: 'PATIENT_HAS_OPEN_CARE', message: 'x', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(q('.destroy-open-care').textContent).toContain('Close the active follow-up and future appointments first.');
    expect(q('.destroy-done')).toBeNull();
  });

  it('400 on confirmLastName shows a field error under the name and sends nothing else', async () => {
    await open();
    await toStep2();
    await fill('PATIENT_REQUEST', 'Wrong');
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    await settle();
    http.expectOne(`${api}/patients/5/destroy`).flush({ status: 400, error: 'VALIDATION_FAILED', message: 'x', fieldErrors: { confirmLastName: 'does not match' } }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(q('#destroy-name-err').textContent).toBe('The last name does not match.');
    expect(q('#destroy-name').getAttribute('aria-invalid')).toBe('true');
    expect(confirm().disabled).toBeFalse(); // may retry
  });

  it('Cancel closes without a POST', async () => {
    await open();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    await toStep2();
    el.querySelectorAll<HTMLButtonElement>('.drawer__footer .btn--secondary')[0].click();
    expect(closed).toBe(1);
    http.expectNone(`${api}/patients/5/destroy`);
  });
});
