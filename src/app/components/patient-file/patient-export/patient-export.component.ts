import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Inject, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { PatientExportService } from '../../../Services/PatientExport.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { fmtFileSize } from '../../../i18n/format';
import { I18nService } from '../../../i18n/i18n.service';
import { apiErrorOf } from '../../../models/api-error.model';
import { ExportDestination, ExportFile, ExportFormat, PatientExportRequest } from '../../../models/patient-export.model';
import { businessToday } from '../../../shared/link.util';
import { RegisterErrors, RegisterForm, emptyRegisterForm, namFields, registerBody, splitFieldTexts } from '../register-fields/register-form';

/**
 * PRIV-A-11: export of the whole patient file (CLINICAL_READ). Two clicks for the common case (PDF handed to the person);
 * « sent to a third party » (CLINICAL_WRITE) asks for the art. 265 register entry, which the server records with the export.
 * One POST per click; the file is downloaded through an object URL that is revoked at once and is never kept.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  selector: 'app-patient-export',
  templateUrl: './patient-export.component.html',
  styles: ['.exp-group { border: 0; padding: 0; margin: 0 0 16px; min-width: 0; } .exp-group legend { padding: 0; margin-bottom: 4px; font-weight: 600; } .exp-check { display: flex; align-items: flex-start; gap: 10px; min-height: 44px; padding: 8px 0; } .exp-check input { flex: none; margin-top: 3px; width: 18px; height: 18px; } .exp-note { margin: 4px 0 0; } .exp-intro { margin: 0 0 16px; } .exp-register { margin: 0 0 16px; } .exp-register .exp-note { margin: 0 0 12px; }']
})
export class PatientExportComponent implements OnInit, OnDestroy {
  @Input() patientId!: number;
  /** The element that opened the panel: gets the focus back on close. */
  @Input() trigger: HTMLElement | null = null;
  @Output() closed = new EventEmitter<void>();
  /** Emitted after a successful THIRD_PARTY export: the register has a new entry. */
  @Output() registered = new EventEmitter<void>();

  @ViewChild('panelEl') panelEl?: ElementRef<HTMLElement>;

  format: ExportFormat = 'PDF';
  destination: ExportDestination = 'PATIENT';
  includeDocuments = false;
  includeHealthNumber = false;
  register: RegisterForm = this.newRegister();
  today = businessToday();
  errors: RegisterErrors = {};
  banner: string | null = null;
  busy = false;
  done: string | null = null;

  constructor(private service: PatientExportService, private apiErrors: ApiErrorsService, private i18n: I18nService, @Inject(DOCUMENT) private doc: Document) {}

  ngOnInit(): void {
    this.doc.body.classList.add('drawer-open');
    setTimeout(() => this.panelEl?.nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  ngOnDestroy(): void {
    this.doc.body.classList.remove('drawer-open');
  }

  private newRegister(): RegisterForm {
    return { ...emptyRegisterForm(), nature: 'WHOLE_FILE' };
  }

  /** Document contents travel only inside the FHIR Bundle; the PDF lists them. */
  setFormat(f: ExportFormat): void {
    this.format = f;
    if (f === 'PDF') {
      this.includeDocuments = false;
    }
    this.touch();
  }

  setDestination(d: ExportDestination): void {
    this.destination = d;
    this.touch();
  }

  touch(): void {
    this.done = null;
    this.banner = null;
    this.errors = {};
  }

  /** The exact request body: `register` only for THIRD_PARTY, documents only with FHIR. */
  body(): PatientExportRequest {
    const body: PatientExportRequest = {
      format: this.format, destination: this.destination,
      includeDocuments: this.format === 'FHIR' && this.includeDocuments, includeHealthNumber: this.includeHealthNumber
    };
    if (this.destination === 'THIRD_PARTY') {
      body.register = registerBody(this.register);
    }
    return body;
  }

  submit(): void {
    if (this.busy) {
      return;
    }
    this.touch();
    if (this.destination === 'THIRD_PARTY') {
      const bad = namFields(this.register);
      for (const field of bad) {
        this.errors[field] = this.i18n.t('error.field.looksLikeHealthNumber');
      }
      if (bad.length) {
        return;
      }
    }
    const body = this.body();
    this.busy = true;
    this.service.export(this.patientId, body).subscribe({
      next: file => {
        this.busy = false;
        this.download(file);
        this.done = this.i18n.t(body.register ? 'pd.export.doneRegistered' : 'pd.export.done');
        if (body.register) {
          this.registered.emit();
        }
        this.reveal('export-done');
      },
      error: err => {
        this.busy = false;
        this.fail(err);
        this.reveal('export-error');
      }
    });
  }

  /** The answer sits at the top of a scrolled body: bring it into view for sighted and screen-reader users. */
  private reveal(id: string): void {
    setTimeout(() => this.doc.getElementById(id)?.focus({ preventScroll: false }));
  }

  private download(file: ExportFile): void {
    const href = URL.createObjectURL(file.blob);
    const a = this.doc.createElement('a');
    a.href = href;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(href);
  }

  private fail(err: unknown): void {
    const api = apiErrorOf(err);
    if (api?.error === 'VALIDATION_FAILED' && Object.keys(api.fieldErrors).length) {
      const split = splitFieldTexts(this.apiErrors.fieldTexts(err), 'register.');
      this.errors = split.errors;
      this.banner = split.other.length ? split.other.join(' ') : null;
      if (!Object.keys(split.errors).length && !split.other.length) {
        this.banner = this.i18n.t('pd.export.error');
      }
    } else if (api?.error === 'EXPORT_TOO_LARGE') {
      const d = api.details as { maxDocumentBytes?: number; documentBytes?: number } | undefined;
      this.banner = typeof d?.maxDocumentBytes === 'number' && typeof d?.documentBytes === 'number'
        ? this.i18n.t('pd.export.tooLarge', { max: fmtFileSize(d.maxDocumentBytes, this.i18n.lang), size: fmtFileSize(d.documentBytes, this.i18n.lang) })
        : this.i18n.t('pd.export.tooLargeNoSize');
    } else if (api?.error === 'RATE_LIMITED') {
      this.banner = this.apiErrors.retryText(err, 'pd.export.limit', 'pd.export.error');
    } else {
      this.banner = this.apiErrors.text(err, 'pd.export.error');
    }
  }

  close(): void {
    if (this.busy) {
      return;
    }
    this.closed.emit();
    this.trigger?.focus();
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
