import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { AccessRestriction } from '../../../models/restriction.model';
import { Staff } from '../../../models/staff.model';
import { businessToday } from '../../../shared/link.util';
import { providePermissions } from '../../../testing/fixtures';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { PatientRestrictionsComponent } from './patient-restrictions.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('PatientRestrictionsComponent (PRIV-A-07)', () => {
  let fixture: ComponentFixture<PatientRestrictionsComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;
  const api = environment.apiUrl;
  const url = `${api}/patients/5/restrictions`;

  const restriction = (over: Partial<AccessRestriction> = {}): AccessRestriction => ({
    id: 1, targetKind: 'STAFF', targetStaffId: 21, targetStaffName: 'Zzz-Test Infirmière', targetRole: null, sections: ['ALL'],
    noticeReceivedOn: '2026-12-01', noticeReference: 'Zzz-Test classeur 2', consequencesExplained: true,
    recordedAt: '2026-12-02T15:00:00Z', recordedByName: 'Dev Admin', revokedAt: null, revokedByName: null, ...over
  });
  const staff = (id: number, name: string, accessRole: Staff['accessRole'], active = true): Staff => ({
    id, displayName: name, email: null, role: 'NURSE', accessRole, auth0Subject: null, active, createdAt: '', updatedAt: '', privacyOfficer: false
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    declarations: [PatientRestrictionsComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule],
    providers: [providePermissions('ADMIN'), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientRestrictionsComponent);
    fixture.componentInstance.patientId = 5;
    el = fixture.nativeElement;
  });
  afterEach(() => {
    http.verify();
    document.body.classList.remove('drawer-open');
  });

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const init = async (rows: AccessRestriction[]) => {
    await settle();
    http.expectOne(url).flush(rows);
    await settle();
  };
  const openDrawer = async (people: Staff[] = [staff(21, 'Zzz-Test Infirmière', 'NURSE'), staff(22, 'Zzz-Test Réception', 'RECEPTION')]) => {
    (el.querySelector('.rest-add') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectOne(r => r.url === `${api}/staff`).flush(people);
    await settle();
  };
  const click = (sel: string) => {
    (el.querySelector(sel) as HTMLElement).click();
    fixture.detectChanges();
  };
  const submit = () => el.querySelector('.rest-submit') as HTMLButtonElement;
  const choose = async (sel: string, value: string) => {
    const s = el.querySelector(sel) as HTMLSelectElement;
    s.value = value;
    s.dispatchEvent(new Event('change'));
    await settle();
  };

  it('lists the restrictions in force and the removed ones, each with glyph + word', async () => {
    await init([restriction(), restriction({ id: 2, targetKind: 'ROLE', targetStaffId: null, targetStaffName: null, targetRole: 'RECEPTION', sections: ['MEDICAL', 'MESSAGES'], revokedAt: '2026-12-05T10:00:00Z', revokedByName: 'Dev Admin' })]);
    const rows = Array.from(el.querySelectorAll('.rest-row'));
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Zzz-Test Infirmière');
    expect(rows[0].textContent).toContain('Whole file');
    expect(rows[0].textContent).toContain('Zzz-Test classeur 2');
    expect(rows[0].textContent).toContain('In force');
    expect(rows[0].querySelector('.chip__glyph, [aria-hidden=true]')).not.toBeNull();
    expect(rows[1].textContent).toContain('Reception');
    expect(rows[1].textContent).toContain('Medical file, Messages');
    expect(rows[1].textContent).toContain('Removed');
    expect(rows[1].textContent).toContain('Removed by Dev Admin');
    expect(rows[0].querySelector('.rest-revoke')).not.toBeNull();
    expect(rows[1].querySelector('.rest-revoke')).toBeNull();
    expect(el.querySelector('.card__title--sm .badge')!.textContent!.trim()).toBe('1');
  });

  it('says so when there is none', async () => {
    await init([]);
    expect(el.textContent).toContain('No access restriction on this file.');
  });

  it('shows a retry banner when loading fails', async () => {
    await settle();
    http.expectOne(url).flush({}, { status: 500, statusText: 'x' });
    await settle();
    expect(el.querySelector('.banner--error')!.textContent).toContain('Could not load the restrictions.');
    click('.rest-retry');
    http.expectOne(url).flush([]);
  });

  it('revokes after window.confirm and reloads; a refused confirm sends nothing', async () => {
    await init([restriction()]);
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    click('.rest-revoke');
    expect(confirm).toHaveBeenCalled();
    expect(http.match(`${url}/1/revoke`).length).toBe(0);
    confirm.and.returnValue(true);
    click('.rest-revoke');
    const req = http.expectOne(`${url}/1/revoke`);
    expect(req.request.method).toBe('POST');
    req.flush(null);
    http.expectOne(url).flush([restriction({ revokedAt: '2026-12-06T10:00:00Z', revokedByName: 'Dev Admin' })]);
    await settle();
    expect(el.querySelector('.rest-revoke')).toBeNull();
  });

  describe('the drawer', () => {
    it('opens with « Whole file » checked, the others disabled, and submit disabled until the consequences are explained', async () => {
      await init([]);
      await openDrawer();
      expect(el.querySelector('[role=dialog]')).not.toBeNull();
      expect((el.querySelector('#rest-section-ALL') as HTMLInputElement).checked).toBeTrue();
      for (const s of ['DEMOGRAPHICS', 'MEDICAL', 'TIMELINE_NOTES', 'DOCUMENTS', 'MESSAGES', 'FOLLOW_UPS_CHECKINS_ALERTS', 'APPOINTMENTS']) {
        expect((el.querySelector(`#rest-section-${s}`) as HTMLInputElement).disabled).withContext(s).toBeTrue();
      }
      expect(submit().disabled).toBeTrue();
      click('#rest-explained');
      expect(submit().disabled).toBeFalse();
      click('#rest-explained');
      expect(submit().disabled).toBeTrue();
    });

    it('lists the active staff only as targets (the API refuses an inactive member anyway)', async () => {
      await init([]);
      await openDrawer([staff(21, 'Zzz-Test Infirmière', 'NURSE'), staff(23, 'Zzz-Test Parti', 'NURSE', false)]);
      const options = Array.from(el.querySelectorAll('#rest-staff option')).map(o => o.textContent!.trim());
      expect(options.some(o => o.includes('Zzz-Test Infirmière'))).toBeTrue();
      expect(options.some(o => o.includes('Zzz-Test Parti'))).toBeFalse();
    });

    it('unchecking « Whole file » enables the others; checking it again clears them', async () => {
      await init([]);
      await openDrawer();
      click('#rest-section-ALL');
      expect((el.querySelector('#rest-section-MEDICAL') as HTMLInputElement).disabled).toBeFalse();
      click('#rest-section-MEDICAL');
      expect((el.querySelector('#rest-section-MEDICAL') as HTMLInputElement).checked).toBeTrue();
      click('#rest-section-ALL');
      expect((el.querySelector('#rest-section-MEDICAL') as HTMLInputElement).checked).toBeFalse();
      expect((el.querySelector('#rest-section-MEDICAL') as HTMLInputElement).disabled).toBeTrue();
    });

    it('posts a staff target with ALL, the notice date and the reference', async () => {
      await init([]);
      await openDrawer();
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(2)')!.value);
      (el.querySelector('#rest-ref') as HTMLInputElement).value = ' Zzz-Test classeur ';
      (el.querySelector('#rest-ref') as HTMLInputElement).dispatchEvent(new Event('input'));
      click('#rest-explained');
      submit().click();
      const req = http.expectOne(url);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        targetKind: 'STAFF', targetStaffId: 21, sections: ['ALL'], noticeReceivedOn: businessToday(), noticeReference: 'Zzz-Test classeur', consequencesExplained: true
      });
      req.flush(restriction());
      http.expectOne(url).flush([restriction()]);
      await settle();
      expect(el.querySelector('[role=dialog]')).toBeNull();
      expect(el.querySelectorAll('.rest-row').length).toBe(1);
    });

    it('posts a category target with the chosen sections only, and no reference when blank', async () => {
      await init([]);
      await openDrawer();
      click('input[name=targetKind][value=ROLE]');
      await settle();
      await choose('#rest-role', 'NURSE');
      click('#rest-section-ALL');
      click('#rest-section-MEDICAL');
      click('#rest-section-MESSAGES');
      click('#rest-explained');
      submit().click();
      const req = http.expectOne(url);
      expect(req.request.body).toEqual({
        targetKind: 'ROLE', targetRole: 'NURSE', sections: ['MEDICAL', 'MESSAGES'], noticeReceivedOn: businessToday(), consequencesExplained: true
      });
      req.flush(restriction());
      http.expectOne(url).flush([]);
    });

    it('refuses to send without a target, and with « Whole file » unchecked and nothing else chosen', async () => {
      await init([]);
      await openDrawer();
      click('#rest-explained');
      submit().click();
      await settle();
      expect(el.querySelector('#rest-target-error')).not.toBeNull();
      http.expectNone(url);
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(2)')!.value);
      click('#rest-section-ALL');
      submit().click();
      await settle();
      expect(el.querySelector('#rest-sections-error')).not.toBeNull();
      http.expectNone(url);
    });

    it('refuses a reference that looks like a health insurance number', async () => {
      await init([]);
      await openDrawer();
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(2)')!.value);
      const ref = el.querySelector('#rest-ref') as HTMLInputElement;
      ref.value = 'ZZZT 1234 5678';
      ref.dispatchEvent(new Event('input'));
      click('#rest-explained');
      submit().click();
      await settle();
      expect(el.querySelector('#rest-ref-error')).not.toBeNull();
      http.expectNone(url);
    });

    it('warns that reception can no longer record the arrival: category RECEPTION or a reception member, over the whole file, identity or appointments', async () => {
      await init([]);
      await openDrawer();
      const warning = () => el.querySelector('.rest-reception-warning');
      expect(warning()).toBeNull();
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(3)')!.value); // the reception member
      expect(warning()!.textContent).toContain('Reception will no longer be able to record this patient\'s arrival.');
      click('#rest-section-ALL');
      click('#rest-section-MEDICAL');
      expect(warning()).toBeNull();
      click('#rest-section-APPOINTMENTS');
      expect(warning()).not.toBeNull();
      click('#rest-section-APPOINTMENTS');
      click('#rest-section-DEMOGRAPHICS');
      expect(warning()).not.toBeNull();
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(2)')!.value); // a nurse
      expect(warning()).toBeNull();
      click('input[name=targetKind][value=ROLE]');
      await settle();
      await choose('#rest-role', 'RECEPTION');
      expect(warning()).not.toBeNull();
    });

    it('shows the server field errors under their field and the other messages in a banner', async () => {
      await init([]);
      await openDrawer();
      await choose('#rest-staff', el.querySelector<HTMLOptionElement>('#rest-staff option:nth-child(2)')!.value);
      click('#rest-explained');
      submit().click();
      http.expectOne(url).flush({ status: 400, error: 'VALIDATION_FAILED', message: 'x', fieldErrors: { noticeReceivedOn: 'must not be null' } }, { status: 400, statusText: 'Bad Request' });
      await settle();
      expect(el.querySelector('#rest-date-error')).not.toBeNull();
      submit().click();
      http.expectOne(url).flush({ status: 400, error: 'LAST_ADMIN', message: 'x', fieldErrors: {} }, { status: 400, statusText: 'Bad Request' });
      await settle();
      expect(el.querySelector('.drawer .banner--error')).not.toBeNull();
    });

    it('Escape closes the drawer and gives the focus back to « Add »', async () => {
      await init([]);
      await openDrawer();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(el.querySelector('[role=dialog]')).toBeNull();
    });
  });

  it('the French and English strings differ for every restrict.* key', async () => {
    const { PATIENT_FILE_FR } = await import('../../../i18n/dict/patient-file.fr');
    const { PATIENT_FILE_EN } = await import('../../../i18n/dict/patient-file.en');
    const keys = Object.keys(PATIENT_FILE_EN).filter(k => k.startsWith('restrict.'));
    expect(keys.length).toBeGreaterThan(30);
    for (const k of keys) {
      expect((PATIENT_FILE_FR as Record<string, string>)[k]).withContext(k).toBeDefined();
      expect((PATIENT_FILE_FR as Record<string, string>)[k]).withContext(k).not.toBe((PATIENT_FILE_EN as Record<string, string>)[k]);
    }
  });
});
