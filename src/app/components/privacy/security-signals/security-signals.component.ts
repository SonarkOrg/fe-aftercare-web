import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { SecuritySignalsService } from '../../../Services/SecuritySignals.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { fmtDate } from '../../../i18n/format';
import { I18nService } from '../../../i18n/i18n.service';
import { TKey } from '../../../i18n/i18n.types';
import { SecuritySignal, SecuritySignalKind } from '../../../models/security-signal.model';
import { ChipSpec, GLYPH } from '../../../shared/status';

/** PRIV-A-05: the daily security signals (many files opened, many health-number reveals, a limit reached) for the privacy reader. */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-security-signals',
    templateUrl: './security-signals.component.html',
    standalone: false
})
export class SecuritySignalsComponent implements OnInit {
  signals: SecuritySignal[] = [];
  loading = true;
  errorMessage: string | null = null;
  /** Id of the signal being marked, and the last failure for one row. */
  busyId: number | null = null;
  rowError: { id: number; text: string } | null = null;

  constructor(private service: SecuritySignalsService, private i18n: I18nService, private errors: ApiErrorsService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.service.list({ acknowledged: false }).subscribe({
      next: list => {
        this.signals = list;
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.errorMessage = this.errors.text(err, 'signals.error.load');
      }
    });
  }

  acknowledge(s: SecuritySignal): void {
    if (this.busyId !== null) {
      return;
    }
    this.busyId = s.id;
    this.rowError = null;
    this.service.acknowledge(s.id).subscribe({
      next: done => {
        this.busyId = null;
        this.signals = this.signals.map(x => (x.id === done.id ? done : x));
      },
      error: err => {
        this.busyId = null;
        this.rowError = { id: s.id, text: this.errors.text(err, 'signals.error.ack') };
      }
    });
  }

  kindKey(k: SecuritySignalKind): TKey {
    switch (k) {
      case 'DISTINCT_PATIENTS': return 'signals.kind.DISTINCT_PATIENTS';
      case 'REVEALS': return 'signals.kind.REVEALS';
      default: return 'signals.kind.LIMIT_REACHED';
    }
  }

  /** Glyph + word, never colour alone. A reached limit is the more serious signal. */
  chip(k: SecuritySignalKind): ChipSpec {
    const tone = k === 'LIMIT_REACHED' ? 'serious' : 'warning';
    return { tone, glyph: GLYPH[tone], label: { key: this.kindKey(k) } };
  }

  readonly seenChip: ChipSpec = { tone: 'good', glyph: GLYPH.good, label: { key: 'signals.seen' } };

  day(s: SecuritySignal): string {
    return fmtDate(s.signalDay, 'isoDate', this.i18n.lang);
  }

  person(s: SecuritySignal): string {
    return s.actorName || '—';
  }

  ackAria(s: SecuritySignal): string {
    return this.i18n.t('signals.ackAria', { person: this.person(s), day: this.day(s) });
  }
}
