import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Inject, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { PatientDestructionService } from '../../../Services/PatientDestruction.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { fmtDate } from '../../../i18n/format';
import { I18nService } from '../../../i18n/i18n.service';
import { apiErrorOf } from '../../../models/api-error.model';
import {
  DESTRUCTION_COUNT_KEYS, DESTRUCTION_REASONS, DestructionCountKey, DestructionPreview, DestructionReason, DestroyResult
} from '../../../models/patient-destruction.model';

type Step = 'preview' | 'confirm' | 'done';

/**
 * PRIV-A-10: two-step panel to destroy a whole patient file (PATIENT_DELETE, ADMIN).
 * Step 1 shows what the file holds (counts only) and stops when care is still open; step 2 asks for a reason and the last name.
 * Exactly one POST is sent; the page navigates away only after the answer, because the file no longer exists.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  selector: 'app-patient-destroy',
  templateUrl: './patient-destroy.component.html'
})
export class PatientDestroyComponent implements OnInit, OnDestroy {
  @Input() patientId!: number;
  /** The element that opened the panel: gets the focus back on cancel. */
  @Input() trigger: HTMLElement | null = null;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('panelEl') panelEl?: ElementRef<HTMLElement>;

  readonly reasons = DESTRUCTION_REASONS;

  step: Step = 'preview';
  preview: DestructionPreview | null = null;
  loadError: string | null = null;
  reason: DestructionReason | '' = '';
  lastName = '';
  busy = false;
  banner: string | null = null;
  openCareBanner = false;
  fieldErrors: { reason?: string; confirmLastName?: string } = {};
  result: DestroyResult | null = null;

  constructor(
    private service: PatientDestructionService,
    private apiErrors: ApiErrorsService,
    private i18n: I18nService,
    private router: Router,
    @Inject(DOCUMENT) private doc: Document
  ) {}

  ngOnInit(): void {
    this.doc.body.classList.add('drawer-open');
    this.loadPreview();
    setTimeout(() => this.panelEl?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    this.doc.body.classList.remove('drawer-open');
  }

  loadPreview(): void {
    this.loadError = null;
    this.service.preview(this.patientId).subscribe({
      next: p => (this.preview = p),
      error: err => (this.loadError = this.apiErrors.text(err, 'pd.destroy.previewError'))
    });
  }

  /** The non-zero counts only. */
  get shown(): { key: DestructionCountKey; n: number }[] {
    const c = this.preview?.counts;
    return c ? DESTRUCTION_COUNT_KEYS.filter(k => (c[k] ?? 0) > 0).map(k => ({ key: k, n: c[k] })) : [];
  }

  get hasOpenCare(): boolean {
    const o = this.preview?.openItems;
    return !!o && (o.activeFollowUps > 0 || o.futureAppointments > 0);
  }

  get canConfirm(): boolean {
    return !this.busy && this.reason !== '' && this.lastName.trim() !== '';
  }

  next(): void {
    if (this.preview && !this.hasOpenCare) {
      this.step = 'confirm';
      setTimeout(() => (this.doc.getElementById('destroy-reason') as HTMLElement | null)?.focus());
    }
  }

  touch(): void {
    this.fieldErrors = {};
    this.banner = null;
  }

  confirm(): void {
    if (this.step !== 'confirm' || !this.canConfirm || this.reason === '') {
      return;
    }
    this.busy = true;
    this.banner = null;
    this.openCareBanner = false;
    this.fieldErrors = {};
    this.service.destroy(this.patientId, { reason: this.reason, confirmLastName: this.lastName.trim() }).subscribe({
      next: r => {
        this.busy = false;
        this.result = r;
        this.step = 'done';
        setTimeout(() => (this.doc.getElementById('destroy-done') as HTMLElement | null)?.focus());
      },
      error: err => {
        this.busy = false;
        const api = apiErrorOf(err);
        if (api?.error === 'PATIENT_HAS_OPEN_CARE') {
          this.openCareBanner = true;
        } else if (api && Object.keys(api.fieldErrors).length) {
          const texts = this.apiErrors.fieldTexts(err);
          this.fieldErrors = {
            reason: texts['reason'],
            // the only message the server sends for the name is « does not match »: say it in the user's language
            confirmLastName: api.fieldErrors['confirmLastName'] ? this.i18n.t('pd.destroy.nameMismatch') : undefined
          };
        } else {
          this.banner = this.apiErrors.text(err, 'pd.destroy.error');
        }
      }
    });
  }

  get doneText(): string {
    return this.i18n.t('pd.destroy.done', { date: this.result ? fmtDate(this.result.destroyedAt, 'isoDateTime', this.i18n.lang) : '' });
  }

  /** Cancel or Escape before the answer; after it the file is gone, so leaving goes to the patient list. */
  close(): void {
    if (this.busy) {
      return;
    }
    if (this.step === 'done') {
      this.leave();
      return;
    }
    this.closed.emit();
    this.trigger?.focus();
  }

  leave(): void {
    void this.router.navigate(['/patients']);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      this.close();
    } else if (e.key === 'Tab' && this.panelEl) {
      const els = Array.from(this.panelEl.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'));
      if (!els.length) {
        return;
      }
      const first = els[0];
      const last = els[els.length - 1];
      const active = this.doc.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
}
