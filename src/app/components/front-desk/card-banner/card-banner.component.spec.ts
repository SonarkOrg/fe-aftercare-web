import { TestBed } from '@angular/core/testing';
import { I18nTestingModule } from '../../../testing/i18n-testing.module';
import { SharedModule } from '../../../shared/shared.module';
import { CardBannerComponent, CardBannerState } from './card-banner.component';

describe('CardBannerComponent (mismatch question, DESK-01)', () => {
  function setup(lang: 'en' | 'fr' = 'en', state: CardBannerState = { kind: 'mismatch' }) {
    TestBed.configureTestingModule({ imports: [I18nTestingModule.forLang(lang), SharedModule], declarations: [CardBannerComponent] });
    const f = TestBed.createComponent(CardBannerComponent);
    const c = f.componentInstance;
    c.state = state;
    const events: string[] = [];
    c.replaceNumber.subscribe(() => events.push('replace'));
    c.cancelCard.subscribe(() => events.push('cancel'));
    c.noteWithout.subscribe(() => events.push('note'));
    f.detectChanges();
    return { f, c, events, el: f.nativeElement as HTMLElement };
  }

  it('asks the question in English with a warning glyph and word, never a digit', () => {
    const { el } = setup('en');
    const root = el.querySelector('.fd-card-banner')!;
    expect(root.getAttribute('data-kind')).toBe('mismatch');
    expect(root.classList).toContain('banner--warning');
    expect(root.classList).not.toContain('banner--error');
    expect(el.querySelector('.banner__glyph')!.textContent!.trim()).toBe('●');
    expect(el.textContent).toContain("This number doesn't seem to match the one on file. Are you sure this is the right patient?");
    expect(/\d/.test(el.textContent!)).toBeFalse();
  });

  it('asks the question in French', () => {
    const { el } = setup('fr');
    expect(el.textContent).toContain('Ce numéro ne semble pas correspondre à celui du dossier.');
    expect(el.querySelector('.fd-replace-number')!.textContent).toContain('Remplacer le numéro');
    expect(el.querySelector('.fd-cancel-card')!.textContent).toContain('Annuler');
  });

  it('has Replace, Cancel and the existing note-without button; each click emits only its own output', () => {
    const { el, events } = setup('en');
    const replace = el.querySelector<HTMLButtonElement>('.fd-replace-number')!;
    const cancel = el.querySelector<HTMLButtonElement>('.fd-cancel-card')!;
    expect(replace.textContent).toContain('Replace the number');
    expect(cancel.textContent).toContain('Cancel');
    expect(el.querySelector('.fd-note-without')).not.toBeNull();
    replace.click();
    cancel.click();
    expect(events).toEqual(['replace', 'cancel']);
  });

  it('disables every button while busy', () => {
    const { f, c, el } = setup('en');
    c.busy = true;
    f.detectChanges();
    el.querySelectorAll<HTMLButtonElement>('button').forEach(b => expect(b.disabled).toBeTrue());
  });

  it('other kinds keep their tone and show no replace button', () => {
    const { el } = setup('en', { kind: 'inUse', underOne: false });
    expect(el.querySelector('.fd-replace-number')).toBeNull();
    expect(el.querySelector('.fd-card-banner')!.classList).toContain('banner--warning');
  });

  it('at 390 px the three buttons wrap inside the banner, each at least 44 px high, nothing clipped (fr)', () => {
    const { f, el } = setup('fr');
    const host = el as HTMLElement;
    host.style.cssText = 'display:block;width:390px;padding:0 16px;box-sizing:border-box';
    document.body.appendChild(host);
    f.detectChanges();
    const box = host.querySelector('.fd-card-banner')!.getBoundingClientRect();
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('.fd-card-banner button'));
    expect(buttons.length).toBe(3);
    buttons.forEach(b => {
      const r = b.getBoundingClientRect();
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(r.right).toBeLessThanOrEqual(box.right + 0.5);
      expect(r.left).toBeGreaterThanOrEqual(box.left - 0.5);
      expect(b.scrollWidth).toBeLessThanOrEqual(b.clientWidth + 1);
    });
    host.remove();
  });
});
