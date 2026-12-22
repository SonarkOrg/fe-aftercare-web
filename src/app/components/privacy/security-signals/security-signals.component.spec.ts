import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';
import { SecuritySignal } from '../../../models/security-signal.model';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { SecuritySignalsComponent } from './security-signals.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('SecuritySignalsComponent (PRIV-A-05)', () => {
  const url = `${environment.apiUrl}/reports/security-signals`;
  let fixture: ComponentFixture<SecuritySignalsComponent>;
  let http: HttpTestingController | undefined;
  let el: HTMLElement;

  const sig = (over: Partial<SecuritySignal> = {}): SecuritySignal => ({
    id: 1, signalDay: '2026-10-13', kind: 'DISTINCT_PATIENTS', actorName: 'Zzz-Test Nurse', observed: 120, threshold: 80,
    acknowledged: false, acknowledgedAt: null, acknowledgedByName: null, ...over
  });

  async function setup(lang: 'en' | 'fr' = 'en') {
    await TestBed.configureTestingModule({
    declarations: [SecuritySignalsComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(lang)],
    providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SecuritySignalsComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const rows = () => Array.from(el.querySelectorAll('.sig-row'));
  const list = () => http!.expectOne(r => r.url === url);

  beforeEach(() => { http = undefined; });
  afterEach(() => http?.verify());

  it('asks only for the signals nobody has marked as seen yet and shows a loading state', async () => {
    await setup();
    expect(q('[aria-busy=true]')).not.toBeNull();
    const r = list();
    expect(r.request.params.get('acknowledged')).toBe('false');
    r.flush([]);
    await settle();
    expect(el.querySelector('[aria-busy=true]')).toBeNull();
  });

  it('shows an empty line when there is nothing to review', async () => {
    await setup();
    list().flush([]);
    await settle();
    expect(rows().length).toBe(0);
    expect(q('.sig-empty').textContent).toContain('No signal for this period');
  });

  it('renders one row per signal: day, person, kind as glyph + word, observed and threshold', async () => {
    await setup();
    list().flush([sig(), sig({ id: 2, kind: 'REVEALS', observed: 11, threshold: 10, actorName: 'Zzz-Test Clerk' }),
      sig({ id: 3, kind: 'LIMIT_REACHED', observed: 2, threshold: null, actorName: null })]);
    await settle();
    expect(rows().length).toBe(3);
    const first = rows()[0].textContent!;
    expect(first).toContain('2026-10-13');
    expect(first).toContain('Zzz-Test Nurse');
    expect(first).toContain('Unusual number of files viewed');
    expect(first).toContain('120');
    expect(first).toContain('80');
    expect(rows()[1].textContent).toContain('Many health number reveals');
    // a threshold of null shows the count alone; a missing name shows a dash
    const third = rows()[2];
    expect(third.textContent).toContain('Request limit reached');
    expect(third.querySelector('.sig-count')!.textContent!.trim()).toBe('2');
    expect(third.querySelector('.sig-person')!.textContent!.trim()).toBe('—');
    for (const r of rows()) {
      const chip = r.querySelector('.chip')!;
      expect(chip.querySelector('.chip__glyph')!.textContent!.trim().length).toBeGreaterThan(0);
      expect(chip.querySelector('.chip__label')!.textContent!.trim().length).toBeGreaterThan(0);
    }
  });

  it('marks a signal as seen: POST, then the row shows a seen chip and the button is gone', async () => {
    await setup();
    list().flush([sig({ id: 7 })]);
    await settle();
    const btn = q<HTMLButtonElement>('.sig-ack');
    expect(btn.getAttribute('aria-label')).toContain('Zzz-Test Nurse');
    expect(btn.getAttribute('aria-label')).toContain('2026-10-13');
    btn.click();
    const post = http!.expectOne(`${url}/7/acknowledge`);
    expect(post.request.method).toBe('POST');
    post.flush(sig({ id: 7, acknowledged: true, acknowledgedAt: '2026-10-14T12:00:00Z', acknowledgedByName: 'Zzz-Admin' }));
    await settle();
    expect(el.querySelector('.sig-ack')).toBeNull();
    expect(rows()[0].textContent).toContain('Seen');
    expect(rows()[0].textContent).toContain('Zzz-Admin');
  });

  it('a failed acknowledge keeps the button and says so', async () => {
    await setup();
    list().flush([sig({ id: 7 })]);
    await settle();
    q<HTMLButtonElement>('.sig-ack').click();
    http!.expectOne(`${url}/7/acknowledge`).flush({ status: 404, error: 'NOT_FOUND', message: 'x', fieldErrors: {} }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el.querySelector('.sig-ack')).not.toBeNull();
    expect(q('.sig-row-error').getAttribute('role')).toBe('alert');
  });

  it('shows an error banner with Retry when the list fails, and retries', async () => {
    await setup();
    list().flush({ status: 500, error: 'INTERNAL_ERROR', message: 'x', fieldErrors: {} }, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(q('.banner--error')).not.toBeNull();
    q<HTMLButtonElement>('.sig-retry').click();
    list().flush([sig()]);
    await settle();
    expect(rows().length).toBe(1);
  });

  it('is written in French with the same structure', async () => {
    await setup('fr');
    list().flush([sig()]);
    await settle();
    expect(q('h2').textContent).toContain('Signaux de sécurité');
    expect(rows()[0].textContent).toContain('Nombre inhabituel de dossiers consultés');
    expect(q('.sig-ack').textContent).toContain('Marquer comme vu');
  });

  it('uses no hard-coded colour or left border in its template', () => {
    // the component carries no styles of its own: only global glass tokens apply
    expect((SecuritySignalsComponent as any).ɵcmp.styles.length).toBe(0);
  });
});
