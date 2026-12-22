import { Component, ElementRef, HostListener, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { CommunicationService } from '../../../Services/Communication.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { I18nService } from '../../../i18n/i18n.service';
import { apiErrorOf } from '../../../models/api-error.model';
import {
  COMMUNICATION_NATURES, Communication, CommunicationNature, CommunicationRequest, RECIPIENT_KINDS, RecipientKind
} from '../../../models/communication.model';
import { businessToday } from '../../../shared/link.util';
import { looksLikeNam } from '../../../shared/ramq.util';
import { ChipSpec, communicationCorrectedChip } from '../../../shared/status';

type FormField = 'communicatedOn' | 'nature' | 'natureDetail' | 'recipientKind' | 'recipientName' | 'purpose' | 'justification';
/** The free-text fields: a health insurance number must never be typed into them (the API refuses it too). */
const FREE_TEXT: FormField[] = ['natureDetail', 'recipientName', 'purpose', 'justification'];

/** The art. 265 register of one patient (PRIV-A-25): what left the clinic, to whom, why. Append-only; CLINICAL_READ to see, CLINICAL_WRITE to record. */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-patient-communications',
    templateUrl: './patient-communications.component.html',
    // the French button label is longer than the title leaves room for at 390 px: wrap instead of overflowing the page
    // purpose and justification are the point of the register: never cut them with an ellipsis
    styles: ['.comm-head { flex-wrap: wrap; row-gap: 8px; } .comm-row { flex-wrap: wrap; } .comm-row .row__sub { white-space: normal; overflow-wrap: anywhere; } .comm-row .row__main { min-width: 0; flex: 1 1 220px; }'],
    standalone: false
})
export class PatientCommunicationsComponent implements OnInit, OnDestroy {
  @Input() patientId = 0;

  readonly natures = COMMUNICATION_NATURES;
  readonly kinds = RECIPIENT_KINDS;
  readonly correctedChip: ChipSpec = communicationCorrectedChip();

  entries: Communication[] = [];
  loading = true;
  loadError = false;

  drawer = false;
  /** The entry being corrected (sent as `correctsId`), or null for a new entry. */
  correcting: Communication | null = null;
  saving = false;
  today = businessToday();
  form = this.emptyForm();
  errors: Partial<Record<FormField, string>> = {};
  banner: string | null = null;

  @ViewChild('drawerEl') drawerEl?: ElementRef<HTMLElement>;
  private trigger: HTMLElement | null = null;

  constructor(private service: CommunicationService, private apiErrors: ApiErrorsService, public i18n: I18nService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    document.body.classList.remove('drawer-open');
  }

  load(): void {
    this.loading = true;
    this.loadError = false;
    this.service.list(this.patientId).subscribe({
      next: rows => {
        this.entries = rows;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.loadError = true;
      }
    });
  }

  /** True when a later entry names this one in `correctsId`. */
  isCorrected(c: Communication): boolean {
    return this.entries.some(e => e.correctsId === c.id);
  }

  /* ---------- drawer ---------- */

  private emptyForm() {
    return {
      communicatedOn: businessToday(), nature: '' as CommunicationNature | '', natureDetail: '', recipientKind: '' as RecipientKind | '',
      recipientName: '', purpose: '', justification: ''
    };
  }

  openRecord(trigger: HTMLElement | null): void {
    this.correcting = null;
    this.form = this.emptyForm();
    this.today = businessToday();
    this.show(trigger);
  }

  /** Append-only: a correction is a new entry that points at `c`; the original stays in the register. */
  openCorrect(c: Communication, trigger: HTMLElement | null): void {
    this.correcting = c;
    this.form = {
      communicatedOn: c.communicatedOn, nature: c.nature, natureDetail: c.natureDetail ?? '', recipientKind: c.recipientKind,
      recipientName: c.recipientName, purpose: c.purpose, justification: c.justification
    };
    this.today = businessToday();
    this.show(trigger);
  }

  private show(trigger: HTMLElement | null): void {
    this.trigger = trigger ?? (document.activeElement as HTMLElement | null);
    this.errors = {};
    this.banner = null;
    this.drawer = true;
    document.body.classList.add('drawer-open');
    setTimeout(() => this.drawerEl?.nativeElement.querySelector<HTMLElement>('input, select')?.focus());
  }

  closeDrawer(): void {
    if (!this.drawer) {
      return;
    }
    this.drawer = false;
    document.body.classList.remove('drawer-open');
    this.trigger?.focus();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (!this.drawer) {
      return;
    }
    if (e.key === 'Escape') {
      this.closeDrawer();
    } else if (e.key === 'Tab' && this.drawerEl) {
      const els = Array.from(this.drawerEl.nativeElement.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'));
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

  /** The body to send: texts trimmed, the detail only for « Other ». */
  private body(): CommunicationRequest {
    const f = this.form;
    const detail = f.nature === 'OTHER' ? f.natureDetail.trim() : '';
    return {
      communicatedOn: f.communicatedOn, nature: f.nature as CommunicationNature, natureDetail: detail || null,
      recipientKind: f.recipientKind as RecipientKind, recipientName: f.recipientName.trim(), purpose: f.purpose.trim(),
      justification: f.justification.trim(), correctsId: this.correcting?.id ?? null
    };
  }

  save(): void {
    if (this.saving) {
      return;
    }
    this.errors = {};
    this.banner = null;
    for (const field of FREE_TEXT) {
      if (looksLikeNam(this.form[field])) {
        this.errors[field] = this.i18n.t('error.field.looksLikeHealthNumber');
      }
    }
    if (Object.keys(this.errors).length) {
      return;
    }
    this.saving = true;
    this.service.record(this.patientId, this.body()).subscribe({
      next: () => {
        this.saving = false;
        this.closeDrawer();
        this.load();
      },
      error: err => {
        this.saving = false;
        if (Object.keys(apiErrorOf(err)?.fieldErrors ?? {}).length) {
          const texts = this.apiErrors.fieldTexts(err);
          const unknown: string[] = [];
          for (const [field, text] of Object.entries(texts)) {
            if ((FREE_TEXT as string[]).concat(['communicatedOn', 'nature', 'recipientKind']).includes(field)) {
              this.errors[field as FormField] = text;
            } else {
              unknown.push(text);
            }
          }
          this.banner = unknown.length ? unknown.join(' ') : null;
        } else {
          this.banner = this.apiErrors.text(err, 'comm.error.save');
        }
      }
    });
  }
}
