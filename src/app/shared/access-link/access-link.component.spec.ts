import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { I18nTestingModule } from '../../testing/i18n-testing.module';
import { SHARED_DECLARATIONS } from '../../testing/shared-declarations';
import { AccessLinkComponent } from './access-link.component';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

/** A-44: a successful copy of the plaintext link is reported to the API (audit ACCESS_LINK_CODE_COPIED). */
describe('AccessLinkComponent copy report', () => {
  let fixture: ComponentFixture<AccessLinkComponent>;
  let component: AccessLinkComponent;
  let http: HttpTestingController;
  let el: HTMLElement;
  const api = environment.apiUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    declarations: [AccessLinkComponent, ...SHARED_DECLARATIONS],
    imports: [I18nTestingModule.forLang()],
    providers: [provideHttpClient(withXhr(), withInterceptorsFromDi()), provideHttpClientTesting()]
}).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AccessLinkComponent);
    component = fixture.componentInstance;
    component.code = 'Zzz-test-code';
    el = fixture.nativeElement;
  });
  afterEach(() => http.verify());

  const clipboard = (result: Promise<void>) => spyOn(navigator.clipboard, 'writeText').and.returnValue(result);
  const click = async () => {
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button')!.click();
    for (let i = 0; i < 4; i++) { await Promise.resolve(); }
    fixture.detectChanges();
  };

  it('posts the follow-up copy report once after a successful copy', async () => {
    component.kind = 'followUp';
    component.targetId = 7;
    clipboard(Promise.resolve());
    await click();
    const req = http.expectOne(`${api}/follow-ups/7/access-code/copied`);
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('posts the appointment copy report', async () => {
    component.kind = 'appointment';
    component.targetId = 9;
    clipboard(Promise.resolve());
    await click();
    http.expectOne(`${api}/appointments/9/access-code/copied`).flush(null, { status: 204, statusText: 'No Content' });
  });

  it('reports nothing when the clipboard refuses, and shows the manual-copy hint', async () => {
    component.kind = 'followUp';
    component.targetId = 7;
    clipboard(Promise.reject(new Error('denied')));
    await click();
    http.expectNone(`${api}/follow-ups/7/access-code/copied`);
    expect(el.querySelector('.copy-message')!.textContent).toContain('Ctrl+C');
  });

  it('swallows a failing report and still shows the copied message', async () => {
    component.kind = 'appointment';
    component.targetId = 9;
    clipboard(Promise.resolve());
    await click();
    http.expectOne(`${api}/appointments/9/access-code/copied`).flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(el.querySelector('.copy-message')!.textContent).toBeTruthy();
    expect(component.message).toBe('Copied');
  });

  it('makes no call when kind or targetId is missing', async () => {
    clipboard(Promise.resolve());
    await click();
    expect(component.message).toBe('Copied');
  });
});
