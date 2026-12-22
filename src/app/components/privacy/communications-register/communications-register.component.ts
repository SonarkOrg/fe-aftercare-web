import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Permissions } from '../../../auth/permissions.service';
import { CommunicationService } from '../../../Services/Communication.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { I18nService } from '../../../i18n/i18n.service';
import { apiErrorOf } from '../../../models/api-error.model';
import { CommunicationReportRow } from '../../../models/communication.model';
import { businessToday } from '../../../shared/link.util';
import { ChipSpec, communicationCorrectedChip } from '../../../shared/status';

/** The API refuses a longer window (CommunicationRegisterService.MAX_REPORT_DAYS). */
export const MAX_WINDOW_DAYS = 400;

/** Same calendar day one year earlier (29 February becomes 28 February), like the API's default of "the last 12 months". */
function oneYearBefore(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y - 1, m, 0)).getUTCDate();
  return `${y - 1}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/**
 * The art. 265 register over a window, for the privacy officer (PRIV-A-25, AUDIT_READ). The API sends every entry of the window
 * (never truncated); the CSV carries the same rows, with the patient's name and birth date, so it is a sensitive file.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-communications-register',
    templateUrl: './communications-register.component.html',
    standalone: false
})
export class CommunicationsRegisterComponent implements OnInit {
  from = '';
  to = '';
  rows: CommunicationReportRow[] = [];
  loading = true;
  errorMessage: string | null = null;
  filterError: string | null = null;
  csvBusy = false;
  csvError = false;
  readonly correctedChip: ChipSpec = communicationCorrectedChip();
  /** The window of the rows being shown (the CSV downloads this one, even if the fields were edited since). */
  private applied = { from: '', to: '' };

  constructor(private service: CommunicationService, private apiErrors: ApiErrorsService, public i18n: I18nService, private permissions: Permissions) {}

  /** The patient file (clinical tabs) opens only with CLINICAL_READ; a privacy officer without it sees the name as text. */
  get canOpenFile(): boolean {
    return this.permissions.can('CLINICAL_READ');
  }

  ngOnInit(): void {
    this.to = businessToday();
    this.from = oneYearBefore(this.to);
    this.apply();
  }

  apply(): void {
    this.filterError = null;
    if (!this.from || !this.to) {
      this.filterError = this.i18n.t('error.field.required');
      return;
    }
    if (this.from > this.to) {
      this.filterError = this.i18n.t('settings.log.startAfterEnd');
      return;
    }
    if ((Date.parse(this.to) - Date.parse(this.from)) / 86_400_000 + 1 > MAX_WINDOW_DAYS) {
      this.filterError = this.i18n.t('error.field.rangeMax', { days: MAX_WINDOW_DAYS });
      return;
    }
    this.applied = { from: this.from, to: this.to };
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.service.report(this.applied.from, this.applied.to).subscribe({
      next: r => {
        this.rows = r.rows;
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.rows = [];
        const fields = Object.values(this.apiErrors.fieldTexts(err));
        this.errorMessage = apiErrorOf(err)?.error === 'VALIDATION_FAILED' && fields.length ? fields.join(' ') : this.apiErrors.text(err, 'privacy.reg.loadError');
      }
    });
  }

  /** True when a later entry of the window names this one in `correctsId`. */
  isCorrected(r: CommunicationReportRow): boolean {
    return this.rows.some(x => x.correctsId === r.id);
  }

  downloadCsv(): void {
    if (this.csvBusy) {
      return;
    }
    this.csvBusy = true;
    this.csvError = false;
    this.service.csv(this.applied.from, this.applied.to).subscribe({
      next: file => {
        this.csvBusy = false;
        const href = URL.createObjectURL(file.blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = file.filename;
        a.click();
        URL.revokeObjectURL(href);
      },
      error: () => {
        this.csvBusy = false;
        this.csvError = true;
      }
    });
  }
}
