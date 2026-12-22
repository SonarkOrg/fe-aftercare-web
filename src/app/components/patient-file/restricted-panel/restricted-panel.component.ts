import { Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { RestrictionService } from '../../../Services/Restriction.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { I18nService } from '../../../i18n/i18n.service';
import { RestrictedSection, RestrictedState, RESTRICTED_SECTIONS } from '../../../models/restriction.model';
import { SECTION_KEY } from '../patient-restrictions/patient-restrictions.component';

export type { RestrictedState };

/**
 * « Accès restreint à la demande du patient » (PRIV-A-07). Neutral on purpose (ℹ + words, no alarm): the patient asked for it.
 * With `overridable`, « Accès d'urgence (art. 7 al. 2) » opens a dialog with the two confirmations the API requires.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-restricted-panel',
    templateUrl: './restricted-panel.component.html',
    styles: [':host { display: block; margin: 16px 0; } .restricted-panel .btn-row { margin-top: 12px; display: flex; } .rest-check { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 8px 0; } .rest-check input { flex: none; margin-top: 3px; }'],
    standalone: false
})
export class RestrictedPanelComponent implements OnDestroy {
  @Input() patientId = 0;
  @Input() state: RestrictedState = { sections: [], overridable: false };
  /** The emergency access was granted: the page reloads the file. */
  @Output() overridden = new EventEmitter<void>();

  dialog = false;
  life = false;
  consent = false;
  sending = false;
  error: string | null = null;

  @ViewChild('dialogEl') dialogEl?: ElementRef<HTMLElement>;
  private trigger: HTMLElement | null = null;

  constructor(private service: RestrictionService, private apiErrors: ApiErrorsService, private i18n: I18nService) {}

  ngOnDestroy(): void {
    document.body.classList.remove('drawer-open');
  }

  /** The sections named by the API, in the clinic's order; a value this build does not know is left out. */
  get sectionsText(): string {
    const known = RESTRICTED_SECTIONS.filter((s): s is RestrictedSection => this.state.sections.includes(s));
    return known.map(s => this.i18n.t(SECTION_KEY[s])).join(', ');
  }

  get canSubmit(): boolean {
    return this.life && this.consent && !this.sending;
  }

  open(trigger: HTMLElement | null): void {
    this.trigger = trigger;
    this.life = false;
    this.consent = false;
    this.error = null;
    this.dialog = true;
    document.body.classList.add('drawer-open');
    setTimeout(() => this.dialogEl?.nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  close(): void {
    if (!this.dialog) {
      return;
    }
    this.dialog = false;
    document.body.classList.remove('drawer-open');
    this.trigger?.focus();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (!this.dialog) {
      return;
    }
    if (e.key === 'Escape') {
      this.close();
    } else if (e.key === 'Tab' && this.dialogEl) {
      const els = Array.from(this.dialogEl.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
      if (!els.length) {
        return;
      }
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  submit(): void {
    if (!this.canSubmit) {
      return;
    }
    this.sending = true;
    this.error = null;
    this.service.override(this.patientId, { reason: 'LIFE_OR_INTEGRITY_AT_RISK', consentNotObtainableInTime: true }).subscribe({
      next: () => {
        this.sending = false;
        this.close();
        this.overridden.emit();
      },
      error: err => {
        this.sending = false;
        this.error = this.apiErrors.text(err, 'restrict.error.override');
      }
    });
  }
}
