import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { AccessLinkService } from '../../Services/AccessLink.service';
import { I18nService } from '../../i18n/i18n.service';
import { buildPatientLink } from '../link.util';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-access-link',
    templateUrl: './access-link.component.html',
    standalone: false
})
export class AccessLinkComponent {
  @Input() code = '';
  /** What the code belongs to; with `targetId` a successful copy is reported to the API (A-44). Both absent = nothing reported. */
  @Input() kind: 'followUp' | 'appointment' | null = null;
  @Input() targetId: number | null = null;
  message = '';

  constructor(private i18n: I18nService, private links: AccessLinkService) {}

  get link(): string {
    return buildPatientLink(this.code);
  }

  copy(input: HTMLInputElement): void {
    const fallback = () => {
      input.select();
      this.message = this.i18n.t('accessLink.pressCopy');
    };
    try {
      navigator.clipboard.writeText(this.link).then(() => {
        this.message = this.i18n.t('accessLink.copied');
        this.reportCopy();
      }, fallback);
    } catch {
      fallback();
    }
  }

  /** Best effort: the audit row must never block or spoil a copy that worked. */
  private reportCopy(): void {
    if (this.kind === null || this.targetId === null) {
      return;
    }
    const call = this.kind === 'followUp' ? this.links.copiedFollowUp(this.targetId) : this.links.copiedAppointment(this.targetId);
    call.subscribe({ error: () => { /* ignored on purpose */ } });
  }
}
