import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { Communication } from '../../../models/communication.model';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { providePermissions } from '../../../testing/fixtures';
import { businessToday } from '../../../shared/link.util';
import { PatientCommunicationsComponent } from './patient-communications.component';
import { RegisterFieldsComponent } from '../register-fields/register-fields.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('PatientCommunicationsComponent (PRIV-A-25)', () => {
  let fixture: ComponentFixture<PatientCommunicationsComponent>;
  let component: PatientCommunicationsComponent;
  let http: HttpTestingController;
  let el: HTMLElement;
  const api = environment.apiUrl;
  const url = `${api}/patients/5/communications`;

  const entry = (over: Partial<Communication> = {}): Communication => ({
    id: 1, patientId: 5, communicatedOn: '2026-11-20', nature: 'FILE_EXTRACT', natureDetail: null, recipientKind: 'INSURER',
    recipientName: 'Zzz-Test Assureur', purpose: 'Zzz-Test finalité', justification: 'Zzz-Test justification', source: 'MANUAL', correctsId: null,
    recordedAt: '2026-11-20T15:00:00Z', recordedByName: 'Dev Nurse', ...over
  });

  const setup = async (role: 'NURSE' | 'RECEPTION' | 'ADMIN' = 'NURSE') => {
    await TestBed.configureTestingModule({
    declarations: [PatientCommunicationsComponent, RegisterFieldsComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule, RouterTestingModule],
    providers: [providePermissions(role), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatientCommunicationsComponent);
    component = fixture.componentInstance;
    component.patientId = 5;
    el = fixture.nativeElement;
  };
  afterEach(() => {
    http.verify();
    document.body.classList.remove('drawer-open');
  });
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const init = async (rows: Communication[]) => {
    await settle();
    http.expectOne(url).flush(rows);
    await settle();
  };
  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;

  describe('list', () => {
    beforeEach(() => setup());

    it('shows the title, the count and the empty state', async () => {
      await init([]);
      expect(q('.comm-card h2').textContent).toContain('Communications outside the clinic');
      expect(q('.comm-card .badge').textContent).toBe('0');
      expect(el.textContent).toContain('No communication recorded.');
    });

    it('lists the rows in the order the API sent them, with enum labels, recipient, purpose, justification and recorder', async () => {
      await init([entry({ id: 2, nature: 'WHOLE_FILE', recipientKind: 'LAWYER', communicatedOn: '2026-11-25' }), entry({ id: 1 })]);
      const rows = Array.from(el.querySelectorAll('.comm-row'));
      expect(rows.length).toBe(2);
      expect(rows[0].querySelector('.row__name')!.textContent).toContain('Whole file');
      expect(rows[0].textContent).toContain('Lawyer');
      expect(rows[1].querySelector('.row__name')!.textContent).toContain('File extract');
      expect(rows[1].textContent).toContain('Insurer');
      expect(rows[1].textContent).toContain('Zzz-Test Assureur');
      expect(rows[1].textContent).toContain('Zzz-Test finalité');
      expect(rows[1].textContent).toContain('Zzz-Test justification');
      expect(rows[1].textContent).toContain('Dev Nurse');
      expect(rows[1].textContent).toContain('20 Nov 2026');
    });

    it('shows the free detail of an OTHER entry next to its label', async () => {
      await init([entry({ nature: 'OTHER', natureDetail: 'Zzz-Test photographie' })]);
      expect(q('.comm-row .row__name').textContent).toContain('Other');
      expect(q('.comm-row .row__name').textContent).toContain('Zzz-Test photographie');
    });

    it('marks an entry that a later entry corrects with the neutral « Corrected » chip (glyph + word); the correction itself is unmarked', async () => {
      await init([entry({ id: 2, correctsId: 1 }), entry({ id: 1 })]);
      const rows = Array.from(el.querySelectorAll('.comm-row'));
      expect(rows[0].querySelector('.chip')).toBeNull();
      const chip = rows[1].querySelector('.chip')!;
      expect(chip.className).toContain('chip--neutral');
      expect(chip.querySelector('.chip__glyph')!.textContent!.trim()).not.toBe('');
      expect(chip.querySelector('.chip__label')!.textContent).toBe('Corrected');
    });

    it('shows an error with a retry button when the list cannot be loaded, and reloads on retry', async () => {
      await settle();
      http.expectOne(url).flush({ status: 500, error: 'INTERNAL_ERROR', message: 'x', fieldErrors: {} }, { status: 500, statusText: 'x' });
      await settle();
      expect(q('.comm-card [role=alert]').textContent).toContain('Could not load');
      q<HTMLButtonElement>('.comm-retry').click();
      await settle();
      http.expectOne(url).flush([entry()]);
      await settle();
      expect(el.querySelectorAll('.comm-row').length).toBe(1);
    });
  });

  describe('record drawer (CLINICAL_WRITE)', () => {
    const val = async (sel: string, v: string) => {
      const e = q<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(sel);
      e.value = v;
      e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input'));
      await settle();
    };
    const openDrawer = async () => {
      q<HTMLButtonElement>('.comm-add').click();
      await settle();
    };
    const fill = async (over: { nature?: string; detail?: string } = {}) => {
      await val('#comm-date', '2026-11-20');
      await val('#comm-nature', over.nature ?? 'FILE_EXTRACT');
      if (over.detail !== undefined) {
        await val('#comm-detail', over.detail);
      }
      await val('#comm-kind', 'INSURER');
      await val('#comm-name', '  Zzz-Test Assureur  ');
      await val('#comm-purpose', 'Zzz-Test finalité');
      await val('#comm-justification', 'Zzz-Test justification');
    };
    const submit = async () => {
      q<HTMLFormElement>('.drawer form').dispatchEvent(new Event('submit'));
      await settle();
    };

    it('shows « Record a communication » only to a member who can write clinically', async () => {
      await setup('RECEPTION');
      await init([]);
      expect(el.querySelector('.comm-add')).toBeNull();
    });

    describe('as a nurse', () => {
      beforeEach(async () => {
        await setup('NURSE');
        await init([]);
      });

      it('opens a dialog with today (and no later date) preset, empty choices, and the detail field only for « Other »', async () => {
        expect(q('.comm-add').textContent).toContain('Record a communication');
        await openDrawer();
        const dlg = q('.drawer');
        expect(dlg.getAttribute('role')).toBe('dialog');
        expect(dlg.getAttribute('aria-modal')).toBe('true');
        expect(q<HTMLInputElement>('#comm-date').value).toBe(businessToday());
        expect(q<HTMLInputElement>('#comm-date').max).toBe(businessToday());
        expect(q<HTMLSelectElement>('#comm-nature').value).toBe('');
        expect(q<HTMLSelectElement>('#comm-kind').value).toBe('');
        expect(el.querySelector('#comm-detail')).toBeNull();
        await val('#comm-nature', 'OTHER');
        expect(el.querySelector('#comm-detail')).not.toBeNull();
        await val('#comm-nature', 'DOCUMENT');
        expect(el.querySelector('#comm-detail')).toBeNull();
        expect(Array.from(q<HTMLSelectElement>('#comm-nature').options).map(o => o.value).filter(Boolean).length).toBe(8);
        expect(Array.from(q<HTMLSelectElement>('#comm-kind').options).map(o => o.value).filter(Boolean).length).toBe(8);
      });

      it('posts the exact body once (trimmed, no detail unless « Other »), then closes, reloads the list and returns focus to the button', async () => {
        const btn = q<HTMLButtonElement>('.comm-add');
        btn.focus();
        await openDrawer();
        await fill({ nature: 'DOCUMENT', detail: undefined });
        await submit();
        await submit(); // a second submit while the first is in flight is ignored
        const r = http.expectOne(r => r.method === 'POST' && r.url === url);
        expect(r.request.body).toEqual({
          communicatedOn: '2026-11-20', nature: 'DOCUMENT', natureDetail: null, recipientKind: 'INSURER', recipientName: 'Zzz-Test Assureur',
          purpose: 'Zzz-Test finalité', justification: 'Zzz-Test justification', correctsId: null
        });
        r.flush(entry());
        await settle();
        expect(el.querySelector('.drawer')).toBeNull();
        expect(document.body.classList.contains('drawer-open')).toBeFalse();
        http.expectOne(r => r.method === 'GET' && r.url === url).flush([entry()]);
        await settle();
        expect(el.querySelectorAll('.comm-row').length).toBe(1);
        expect(document.activeElement).toBe(btn);
      });

      it('sends the detail with « Other »', async () => {
        await openDrawer();
        await fill({ nature: 'OTHER', detail: ' Zzz-Test photographie ' });
        await submit();
        const r = http.expectOne(r => r.method === 'POST');
        expect(r.request.body.nature).toBe('OTHER');
        expect(r.request.body.natureDetail).toBe('Zzz-Test photographie');
        r.flush(entry());
        await settle();
        http.expectOne(r => r.method === 'GET').flush([]);
      });

      it('shows every 400 field error next to its field, keeps the drawer open and the typed values, and allows a retry', async () => {
        await openDrawer();
        await fill();
        await submit();
        http.expectOne(r => r.method === 'POST').flush(
          { status: 400, error: 'VALIDATION_FAILED', message: 'x', fieldErrors: { communicatedOn: 'must not be in the future', purpose: 'must be between 3 and 500 characters', natureDetail: 'is required when nature is OTHER' } },
          { status: 400, statusText: 'Bad Request' });
        await settle();
        expect(el.querySelector('.drawer')).not.toBeNull();
        expect(q('#comm-date-error').textContent).toContain('Cannot be in the future.');
        expect(q('#comm-purpose-error').textContent).toContain('Between 3 and 500 characters.');
        expect(q<HTMLInputElement>('#comm-name').value).toBe('  Zzz-Test Assureur  ');
        expect(q<HTMLButtonElement>('.comm-submit').disabled).toBeFalse();
        await submit();
        http.expectOne(r => r.method === 'POST').flush(entry());
        await settle();
        http.expectOne(r => r.method === 'GET').flush([]);
      });

      it('shows a banner for a failure that is not a field error', async () => {
        await openDrawer();
        await fill();
        await submit();
        http.expectOne(r => r.method === 'POST').flush({ status: 500, error: 'INTERNAL_ERROR', message: 'x', fieldErrors: {} }, { status: 500, statusText: 'x' });
        await settle();
        expect(q('.drawer [role=alert]').textContent).toContain('Unexpected error');
      });

      it('refuses a health-insurance-number-shaped text in a free field without calling the API', async () => {
        await openDrawer();
        await fill();
        await val('#comm-purpose', 'Dossier de TREM 6854 1212 pour contrôle');
        await submit();
        http.expectNone(r => r.method === 'POST');
        expect(q('#comm-purpose-error').textContent).toContain('looks like a health insurance number');
        expect(el.querySelector('.drawer')).not.toBeNull();
      });

      it('Escape closes the drawer and returns focus to the button', async () => {
        const btn = q<HTMLButtonElement>('.comm-add');
        btn.focus();
        await openDrawer();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await settle();
        expect(el.querySelector('.drawer')).toBeNull();
        expect(document.activeElement).toBe(btn);
      });
    });
  });

  describe('correct an entry', () => {
    const val = async (sel: string, v: string) => {
      const e = q<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(sel);
      e.value = v;
      e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input'));
      await settle();
    };
    const original = () => entry({ id: 1, nature: 'OTHER', natureDetail: 'Zzz-Test détail', recipientKind: 'LAWYER', recipientName: 'Zzz-Test Avocat', communicatedOn: '2026-11-19' });

    it('shows « Correct » on each row to a clinical writer only', async () => {
      await setup('RECEPTION');
      await init([original()]);
      expect(el.querySelector('.comm-correct')).toBeNull();
    });

    describe('as a nurse', () => {
      beforeEach(async () => {
        await setup('NURSE');
        await init([original()]);
      });

      it('opens the drawer pre-filled from the row, titled as a correction, and posts correctsId = the row id with the edited values', async () => {
        const btn = q<HTMLButtonElement>('.comm-row .comm-correct');
        expect(btn.getAttribute('aria-label')).toContain('Zzz-Test Avocat');
        btn.click();
        await settle();
        expect(q('#comm-drawer-title').textContent).toContain('Correct an entry');
        expect(q<HTMLInputElement>('#comm-date').value).toBe('2026-11-19');
        expect(q<HTMLSelectElement>('#comm-nature').value).toBe('OTHER');
        expect(q<HTMLInputElement>('#comm-detail').value).toBe('Zzz-Test détail');
        expect(q<HTMLSelectElement>('#comm-kind').value).toBe('LAWYER');
        expect(q<HTMLInputElement>('#comm-name').value).toBe('Zzz-Test Avocat');
        expect(q<HTMLTextAreaElement>('#comm-purpose').value).toBe('Zzz-Test finalité');
        expect(q<HTMLTextAreaElement>('#comm-justification').value).toBe('Zzz-Test justification');
        await val('#comm-purpose', 'Zzz-Test finalité corrigée');
        q<HTMLFormElement>('.drawer form').dispatchEvent(new Event('submit'));
        await settle();
        const r = http.expectOne(r => r.method === 'POST');
        expect(r.request.body).toEqual({
          communicatedOn: '2026-11-19', nature: 'OTHER', natureDetail: 'Zzz-Test détail', recipientKind: 'LAWYER', recipientName: 'Zzz-Test Avocat',
          purpose: 'Zzz-Test finalité corrigée', justification: 'Zzz-Test justification', correctsId: 1
        });
        r.flush(entry({ id: 2, correctsId: 1 }));
        await settle();
        // the original stays in the list and now carries the « Corrected » chip
        http.expectOne(r => r.method === 'GET').flush([entry({ id: 2, correctsId: 1, purpose: 'Zzz-Test finalité corrigée' }), original()]);
        await settle();
        const rows = Array.from(el.querySelectorAll('.comm-row'));
        expect(rows.length).toBe(2);
        expect(rows[0].querySelector('.chip')).toBeNull();
        expect(rows[1].querySelector('.chip__label')!.textContent).toBe('Corrected');
      });

      it('a plain « Record » after a correction starts empty again and sends correctsId null', async () => {
        q<HTMLButtonElement>('.comm-correct').click();
        await settle();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await settle();
        q<HTMLButtonElement>('.comm-add').click();
        await settle();
        expect(q('#comm-drawer-title').textContent).toContain('Record a communication');
        expect(q<HTMLSelectElement>('#comm-nature').value).toBe('');
        await val('#comm-nature', 'DOCUMENT');
        await val('#comm-kind', 'INSURER');
        await val('#comm-name', 'Zzz-Test Assureur');
        await val('#comm-purpose', 'Zzz-Test finalité');
        await val('#comm-justification', 'Zzz-Test justification');
        q<HTMLFormElement>('.drawer form').dispatchEvent(new Event('submit'));
        await settle();
        const r = http.expectOne(r => r.method === 'POST');
        expect(r.request.body.correctsId).toBeNull();
        r.flush(entry());
        await settle();
        http.expectOne(r => r.method === 'GET').flush([]);
      });

      it('an entry that was already corrected can be corrected again: correctsId is the clicked row, not the first one', async () => {
        http.verify();
        // reload with a correction (id 2) of the original (id 1)
        component.load();
        http.expectOne(url).flush([entry({ id: 2, correctsId: 1 }), original()]);
        await settle();
        const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('.comm-correct'));
        expect(buttons.length).toBe(2);
        buttons[0].click(); // the correction itself (id 2)
        await settle();
        q<HTMLFormElement>('.drawer form').dispatchEvent(new Event('submit'));
        await settle();
        const r = http.expectOne(r => r.method === 'POST');
        expect(r.request.body.correctsId).toBe(2);
        r.flush(entry({ id: 3, correctsId: 2 }));
        await settle();
        http.expectOne(r => r.method === 'GET').flush([]);
      });
    });
  });

  it('shows where an entry came from, except for manual ones', async () => {
    await setup();
    fixture.detectChanges();
    http.expectOne(url).flush([entry({ id: 1, source: 'MANUAL' }), entry({ id: 2, source: 'EXPORT' })]);
    fixture.detectChanges();
    const lines = Array.from(el.querySelectorAll('.comm-source')).map(e => e.textContent);
    expect(lines.length).toBe(1);
    expect(lines[0]).toContain('File export');
  });
});
