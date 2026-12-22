import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, ChangeDetectionStrategy } from '@angular/core';
import { PAGE_ROUTES } from '../pages.module';
import { I18nTestingModule } from '../../testing/i18n-testing.module';
import { PrivacyComponent } from './privacy.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-access-log', template: '<p class="log-stub">log</p>',
    standalone: false
})
class AccessLogStubComponent {}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-security-signals', template: '<p class="signals-stub">signals</p>',
    standalone: false
})
class SecuritySignalsStubComponent {}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-communications-register', template: '<p class="register-stub">register</p>',
    standalone: false
})
class RegisterStubComponent {}

describe('PrivacyComponent (wave-2 contract stub)', () => {
  let fixture: ComponentFixture<PrivacyComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [I18nTestingModule.forLang('fr')],
      declarations: [PrivacyComponent, AccessLogStubComponent, SecuritySignalsStubComponent, RegisterStubComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(PrivacyComponent);
    fixture.detectChanges();
  });

  it('shows the Vie privée title and the access log tab', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')!.textContent).toContain('Vie privée');
    expect(el.querySelector('[role=tab]')!.textContent).toContain("Journal d'accès");
    expect(el.querySelector('.log-stub')).not.toBeNull();
  });

  it('A-05: shows the security signals above the access log in the same panel', () => {
    const panel = (fixture.nativeElement as HTMLElement).querySelector('#ppanel-log')!;
    const signals = panel.querySelector('.signals-stub')!;
    const log = panel.querySelector('.log-stub')!;
    expect(signals).not.toBeNull();
    expect(signals.compareDocumentPosition(log) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  describe('tabs (PRIV-A-25)', () => {
    const el = () => fixture.nativeElement as HTMLElement;
    const tabs = () => Array.from(el().querySelectorAll<HTMLButtonElement>('[role=tab]'));
    const key = (k: string) => {
      el().querySelector('[role=tablist]')!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      fixture.detectChanges();
    };

    it('has the access log and the communications register tabs, the log selected by default', () => {
      expect(tabs().map(t => t.textContent!.trim())).toEqual(["Journal d'accès", 'Registre des communications']);
      expect(tabs().map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false']);
      expect(tabs().map(t => t.getAttribute('tabindex'))).toEqual(['0', '-1']);
      expect(tabs()[1].getAttribute('aria-controls')).toBe('ppanel-register');
      expect(el().querySelector('#ppanel-log')!.hasAttribute('hidden')).toBeFalse();
      expect(el().querySelector('#ppanel-register')!.hasAttribute('hidden')).toBeTrue();
    });

    it('creates the register only after its first selection, and keeps the log mounted (hidden) afterwards', () => {
      expect(el().querySelector('.register-stub')).toBeNull();
      tabs()[1].click();
      fixture.detectChanges();
      expect(tabs().map(t => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
      expect(tabs().map(t => t.getAttribute('tabindex'))).toEqual(['-1', '0']);
      expect(el().querySelector('#ppanel-register .register-stub')).not.toBeNull();
      expect(el().querySelector('#ppanel-register')!.hasAttribute('hidden')).toBeFalse();
      expect(el().querySelector('#ppanel-log')!.hasAttribute('hidden')).toBeTrue();
      expect(el().querySelector('#ppanel-log .log-stub')).not.toBeNull();
    });

    it('arrow keys wrap between the tabs, Home and End jump, and focus follows', async () => {
      tabs()[0].focus();
      key('ArrowRight');
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      key('ArrowRight');
      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
      key('ArrowLeft');
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      key('Home');
      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
      key('End');
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      await new Promise(r => setTimeout(r));
      expect(document.activeElement).toBe(tabs()[1]);
    });

    it('ignores other keys', () => {
      key('a');
      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    });
  });

  it('is routed at /privacy behind the AUDIT_READ permission, and /settings still needs SETTINGS_MANAGE', () => {
    const privacy = PAGE_ROUTES.find(r => r.path === 'privacy')!;
    expect(privacy.component).toBe(PrivacyComponent);
    expect(privacy.data).toEqual({ title: 'page.privacy', permission: 'AUDIT_READ' });
    expect(privacy.canActivate?.length).toBe(1);
    expect(PAGE_ROUTES.find(r => r.path === 'settings')!.data!['permission']).toBe('SETTINGS_MANAGE');
  });
});
