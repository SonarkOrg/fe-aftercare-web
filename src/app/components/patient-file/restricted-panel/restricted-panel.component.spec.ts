import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../../environments/environment';
import { providePermissions } from '../../../testing/fixtures';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../../testing/shared-declarations';
import { RestrictedPanelComponent } from './restricted-panel.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('RestrictedPanelComponent (PRIV-A-07)', () => {
  let fixture: ComponentFixture<RestrictedPanelComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;
  const url = `${environment.apiUrl}/patients/5/restriction-override`;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    declarations: [RestrictedPanelComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang(), FormsModule],
    providers: [providePermissions('NURSE'), provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RestrictedPanelComponent);
    fixture.componentInstance.patientId = 5;
    fixture.componentInstance.state = { sections: ['MEDICAL', 'MESSAGES', 'SOMETHING_NEW'], overridable: true };
    el = fixture.nativeElement;
    fixture.detectChanges();
  });
  afterEach(() => {
    http.verify();
    document.body.classList.remove('drawer-open');
  });

  const click = async (sel: string) => {
    (el.querySelector(sel) as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('is a neutral status panel: ℹ and words, never the error styling, and names the known sections', () => {
    expect(el.querySelector('[role=status]')).not.toBeNull();
    expect(el.querySelector('.banner__glyph')!.textContent).toBe('ℹ');
    expect(el.querySelector('.banner--error, .banner--warning')).toBeNull();
    expect(el.textContent).toContain('Access restricted at the patient\'s request');
    expect(el.textContent).toContain('Medical file, Messages');
    expect(el.textContent).not.toContain('SOMETHING_NEW');
  });

  it('the dialog posts both confirmations, then emits and closes', async () => {
    let done = 0;
    fixture.componentInstance.overridden.subscribe(() => done++);
    await click('.restricted-override');
    expect(el.querySelector('[role=dialog]')!.textContent).toContain('Emergency access (s. 7 para. 2)');
    (el.querySelector('.restricted-submit') as HTMLButtonElement).click();
    http.expectNone(url);
    await click('#override-life');
    await click('#override-consent');
    await click('.restricted-submit');
    http.expectOne(url).flush(null);
    fixture.detectChanges();
    expect(done).toBe(1);
    expect(el.querySelector('[role=dialog]')).toBeNull();
  });

  it('keeps the dialog open and says why when the API refuses', async () => {
    await click('.restricted-override');
    await click('#override-life');
    await click('#override-consent');
    await click('.restricted-submit');
    http.expectOne(url).flush({ status: 403, error: 'FORBIDDEN', message: 'x', fieldErrors: {} }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog] .banner--error')).not.toBeNull();
  });

  it('Escape closes the dialog without posting', async () => {
    await click('.restricted-override');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
  });

  it('offers no emergency button when the API says it is not overridable', () => {
    fixture.componentInstance.state = { sections: ['ALL'], overridable: false };
    fixture.detectChanges();
    expect(el.querySelector('.restricted-override')).toBeNull();
  });
});
