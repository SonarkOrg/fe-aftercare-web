import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { Me } from '../../../models/me.model';
import { providePermissions } from '../../../testing/fixtures';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { RegisterFieldsComponent } from '../register-fields/register-fields.component';
import { PatientExportComponent } from './patient-export.component';

describe('PatientExportComponent (PRIV-A-11)', () => {
  const url = `${environment.apiUrl}/patients/5/export`;
  let fixture: ComponentFixture<PatientExportComponent>;
  let component: PatientExportComponent;
  let http: HttpTestingController;
  let el: HTMLElement;
  let created: Blob[];
  let revoked: string[];
  let clicks: { href: string; download: string }[];

  const setup = async (role: 'NURSE' | 'PHYSICIAN' | 'ADMIN' = 'PHYSICIAN', lang: 'fr' | 'en' = 'fr', over: Partial<Me> = {}) => {
    await TestBed.configureTestingModule({
      imports: [I18nTestingModule.forLang(lang), FormsModule, RouterTestingModule],
      declarations: [PatientExportComponent, RegisterFieldsComponent, ...SHARED_DECLARATIONS],
      providers: [providePermissions(role, over), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientExportComponent);
    component = fixture.componentInstance;
    component.patientId = 5;
    el = fixture.nativeElement;
    await settle();
  };
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const click = async (s: string) => {
    q(s).click();
    await settle();
  };
  const type = async (s: string, v: string) => {
    const i = q<HTMLInputElement>(s);
    i.value = v;
    i.dispatchEvent(new Event('input'));
    await settle();
  };
  const select = async (s: string, v: string) => {
    const i = q<HTMLSelectElement>(s);
    i.value = v;
    i.dispatchEvent(new Event('change'));
    await settle();
  };
  const submit = async () => {
    q<HTMLButtonElement>('.export-submit').click();
    await settle();
  };
  const reqOf = () => http.expectOne(url);
  const answerFile = (r: TestRequest, name: string | null = 'dossier-5-20261222.pdf') => {
    r.flush(new Blob(['%PDF-x']), { headers: name ? { 'Content-Disposition': `attachment; filename="${name}"` } : {} });
  };
  /** An error body arrives as a Blob (responseType 'blob'). */
  const answerError = (r: TestRequest, status: number, body: object) => {
    r.flush(new Blob([JSON.stringify(body)], { type: 'application/json' }), { status, statusText: 'x' });
  };
  const apiError = (status: number, error: string, extra: object = {}) => ({ status, error, message: 'm', fieldErrors: {}, ...extra });

  beforeEach(() => {
    created = [];
    revoked = [];
    clicks = [];
    spyOn(URL, 'createObjectURL').and.callFake(b => {
      created.push(b as Blob);
      return 'blob:test-' + created.length;
    });
    spyOn(URL, 'revokeObjectURL').and.callFake(u => void revoked.push(u));
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
  });
  afterEach(() => http.verify());

  it('defaults to a PDF handed to the person with both boxes off, and sends exactly those keys', async () => {
    await setup();
    expect((q<HTMLInputElement>('#exp-format-pdf')).checked).toBeTrue();
    expect((q<HTMLInputElement>('#exp-dest-patient')).checked).toBeTrue();
    await submit();
    const r = reqOf();
    expect(r.request.method).toBe('POST');
    expect(r.request.responseType).toBe('blob');
    expect(Object.keys(r.request.body as object).sort()).toEqual(['destination', 'format', 'includeDocuments', 'includeHealthNumber']);
    expect(r.request.body).toEqual({ format: 'PDF', destination: 'PATIENT', includeDocuments: false, includeHealthNumber: false });
    answerFile(r);
  });

  it('downloads once with the Content-Disposition name, revokes the object URL and confirms', async () => {
    await setup();
    await submit();
    expect(q<HTMLButtonElement>('.export-submit').disabled).toBeTrue();
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit')); // a second submit while working sends nothing
    answerFile(reqOf());
    await settle();
    expect(created.length).toBe(1);
    expect(clicks.length).toBe(1);
    expect(clicks[0].download).toBe('dossier-5-20261222.pdf');
    expect(revoked).toEqual(['blob:test-1']);
    expect(q('#export-done').textContent).toContain('Fichier téléchargé');
    expect(q<HTMLButtonElement>('.export-submit').disabled).toBeFalse();
  });

  it('falls back to dossier-{id} when there is no Content-Disposition', async () => {
    await setup();
    await click('#exp-format-fhir');
    await submit();
    answerFile(reqOf(), null);
    expect(clicks[0].download).toBe('dossier-5.json');
  });

  it('FHIR can include documents; switching to PDF clears the box, hides it and explains', async () => {
    await setup();
    expect(q('#exp-documents')).toBeNull();
    expect(q('#exp-pdf-docs').textContent).toContain('liste les documents');
    await click('#exp-format-fhir');
    expect(q('#exp-pdf-docs')).toBeNull();
    await click('#exp-documents');
    await submit();
    let r = reqOf();
    expect((r.request.body as { includeDocuments: boolean }).includeDocuments).toBeTrue();
    answerFile(r);
    await settle();
    await click('#exp-format-pdf');
    expect(q('#exp-documents')).toBeNull();
    await submit();
    r = reqOf();
    expect(r.request.body).toEqual({ format: 'PDF', destination: 'PATIENT', includeDocuments: false, includeHealthNumber: false });
    answerFile(r);
    await click('#exp-format-fhir');
    expect(q<HTMLInputElement>('#exp-documents').checked).toBeFalse();
  });

  it('shows the FHIR note and does not block FHIR for the person', async () => {
    await setup();
    expect(q('#exp-format-note').textContent).toContain('FHIR');
    await click('#exp-format-fhir');
    await submit();
    expect((reqOf().request.body as { format: string; destination: string })).toEqual(jasmine.objectContaining({ format: 'FHIR', destination: 'PATIENT' }));
  });

  it('shows the NAM box only with HEALTH_NUMBER_REVEAL, and sends it when ticked', async () => {
    await setup('NURSE', 'fr', { permissions: ['CLINICAL_READ'] });
    expect(q('#exp-nam')).toBeNull();
    expect(q('#exp-dest-third')).toBeNull(); // CLINICAL_WRITE missing
    TestBed.resetTestingModule();
    await setup('PHYSICIAN');
    await click('#exp-nam');
    await submit();
    expect((reqOf().request.body as { includeHealthNumber: boolean }).includeHealthNumber).toBeTrue();
  });

  it('offers « third party » only with CLINICAL_WRITE and the register fields only for it', async () => {
    await setup('PHYSICIAN');
    expect(q('#exp-register')).toBeNull();
    expect(q('#exp-dest-third')).not.toBeNull();
    await click('#exp-dest-third');
    expect(q('#exp-register')).not.toBeNull();
    expect(q('#exp-register').textContent).toContain('automatiquement');
    expect(q<HTMLSelectElement>('#exp-nature').value).toBe('WHOLE_FILE');
    expect(q<HTMLInputElement>('#exp-date').value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('sends the register under the exact CommunicationRequest keys for THIRD_PARTY', async () => {
    await setup('PHYSICIAN');
    await click('#exp-dest-third');
    await select('#exp-kind', 'LAWYER');
    await type('#exp-name', '  Zzz-Test Avocat ');
    await type('#exp-purpose', 'Zzz-Test finalité');
    await type('#exp-justification', 'Zzz-Test fondement');
    await submit();
    const r = reqOf();
    const body = r.request.body as { register: Record<string, unknown> };
    expect(Object.keys(body).sort()).toEqual(['destination', 'format', 'includeDocuments', 'includeHealthNumber', 'register']);
    expect(Object.keys(body.register).sort()).toEqual(['communicatedOn', 'correctsId', 'justification', 'nature', 'natureDetail', 'purpose', 'recipientKind', 'recipientName']);
    expect(body.register).toEqual(jasmine.objectContaining({
      nature: 'WHOLE_FILE', natureDetail: null, recipientKind: 'LAWYER', recipientName: 'Zzz-Test Avocat', purpose: 'Zzz-Test finalité',
      justification: 'Zzz-Test fondement', correctsId: null
    }));
    expect((body as unknown as { destination: string }).destination).toBe('THIRD_PARTY');
    let registered = 0;
    component.registered.subscribe(() => registered++);
    answerFile(r);
    await settle();
    expect(registered).toBe(1);
    expect(q('#export-done').textContent).toContain('registre');
  });

  it('switching back from third party drops `register` from the body', async () => {
    await setup('PHYSICIAN');
    await click('#exp-dest-third');
    await click('#exp-dest-internal');
    await submit();
    const r = reqOf();
    expect('register' in (r.request.body as object)).toBeFalse();
    answerFile(r);
  });

  it('refuses a NAM typed in a register text without sending', async () => {
    await setup('PHYSICIAN');
    await click('#exp-dest-third');
    await type('#exp-purpose', 'TREM 6854 1212');
    await submit();
    http.expectNone(url);
    expect(q('#exp-purpose-error')).not.toBeNull();
  });

  it('puts register.* field errors under the right field (Blob body)', async () => {
    await setup('PHYSICIAN');
    await click('#exp-dest-third');
    await submit();
    answerError(reqOf(), 400, apiError(400, 'VALIDATION_FAILED', { fieldErrors: { 'register.recipientName': 'must not be blank', 'register.purpose': 'must be between 3 and 500 characters', format: 'must not be blank' } }));
    await new Promise(r => setTimeout(r, 20));
    await settle();
    expect(q('#exp-name-error').textContent).toContain('obligatoire');
    expect(q('#exp-purpose-error')).not.toBeNull();
    expect(q('#exp-justification-error')).toBeNull();
    expect(q('#export-error')).not.toBeNull();
    expect(q<HTMLButtonElement>('.export-submit').disabled).toBeFalse();
  });

  const fail = async (status: number, body: object) => {
    await submit();
    answerError(reqOf(), status, body);
    await new Promise(r => setTimeout(r, 20));
    await settle();
    return q('#export-error').textContent ?? '';
  };

  it('403 FORBIDDEN, 403 RESTRICTED and 404 get their own messages', async () => {
    await setup();
    expect(await fail(403, apiError(403, 'FORBIDDEN'))).toContain('autorisation');
    expect(await fail(403, apiError(403, 'RESTRICTED'))).toContain('restreint');
    expect(await fail(404, apiError(404, 'NOT_FOUND'))).toContain('introuvable');
  });

  it('429 says the wait in minutes (fr and en)', async () => {
    await setup();
    expect(await fail(429, apiError(429, 'RATE_LIMITED', { details: { retryAfterSeconds: 1500 } }))).toContain('Réessayez dans 25\u00a0min');
    TestBed.resetTestingModule();
    await setup('PHYSICIAN', 'en');
    expect(await fail(429, apiError(429, 'RATE_LIMITED', { details: { retryAfterSeconds: 1500 } }))).toContain('Try again in 25 min');
  });

  it('409 EXPORT_TOO_LARGE shows megabytes with a decimal comma in French', async () => {
    await setup();
    const text = await fail(409, apiError(409, 'EXPORT_TOO_LARGE', { details: { maxDocumentBytes: 52428800, documentBytes: 73400320 } }));
    expect(text).toContain('70,0\u00a0Mo');
    expect(text).toContain('50,0\u00a0Mo');
    TestBed.resetTestingModule();
    await setup('PHYSICIAN', 'en');
    expect(await fail(409, apiError(409, 'EXPORT_TOO_LARGE', { details: { maxDocumentBytes: 52428800, documentBytes: 73400320 } }))).toContain('70.0\u00a0MB');
  });

  it('a non-JSON error body falls back to a generic message', async () => {
    await setup();
    await submit();
    reqOf().flush(new Blob(['<html>'], { type: 'text/html' }), { status: 400, statusText: 'x' });
    await new Promise(r => setTimeout(r, 20));
    await settle();
    expect(q('#export-error').textContent).toContain('Impossible');
  });

  it('Escape closes and gives the focus back to the trigger', async () => {
    await setup();
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    component.trigger = trigger;
    let closed = 0;
    component.closed.subscribe(() => closed++);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(1);
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
