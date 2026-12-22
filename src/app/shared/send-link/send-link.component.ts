import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { Permissions } from '../../auth/permissions.service';
import { NotificationService } from '../../Services/Notification.service';
import { ApiErrorsService } from '../../i18n/api-errors';
import { I18nModule } from '../../i18n/i18n.module';
import { I18nService } from '../../i18n/i18n.service';
import { TKey } from '../../i18n/i18n.types';
import { apiErrorOf } from '../../models/api-error.model';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ContactPreferences, NotificationChannel, NotificationItem } from '../../models/notification.model';

export interface ChannelOption { channel: NotificationChannel | null; label: string }

const CHANNEL_WORD: Record<NotificationChannel, TKey> = { EMAIL: 'sendLink.channel.EMAIL', SMS: 'sendLink.channel.SMS' };

/** "Send link": queues the patient link by email or SMS (consent, channel and address are checked by the server). */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-send-link',
    imports: [CommonModule, RouterModule, I18nModule],
    templateUrl: './send-link.component.html'
})
export class SendLinkComponent {
  @Input() kind: 'follow-up' | 'appointment' = 'follow-up';
  @Input() targetId = 0;
  @Input() patientId = 0;
  @Output() sent = new EventEmitter<NotificationItem>();

  open = false;
  busy = false;
  loadingPrefs = false;
  prefs: ContactPreferences | null = null;
  success: string | null = null;
  error: string | null = null;
  /** True when the error is NO_CONSENT: the banner then links to the Contacts tab. */
  noConsent = false;

  constructor(private notifications: NotificationService, private host: ElementRef<HTMLElement>, private i18n: I18nService, private errors: ApiErrorsService, private permissions: Permissions) {}

  /** Computed once per preferences load (no getter: stable references for the menu). */
  options: ChannelOption[] = [];

  trackChannel = (_: number, o: ChannelOption): string => o.channel ?? 'preferred';

  private buildOptions(p: ContactPreferences): ChannelOption[] {
    const other: NotificationChannel = p.preferredChannel === 'EMAIL' ? 'SMS' : 'EMAIL';
    const otherAvailable = other === 'EMAIL' ? p.emailAvailable : p.smsAvailable;
    const out: ChannelOption[] = [{ channel: null, label: this.i18n.t('sendLink.byPreferred', { channel: this.i18n.t(CHANNEL_WORD[p.preferredChannel]) }) }];
    if (otherAvailable) {
      out.push({ channel: other, label: this.i18n.t('sendLink.by', { channel: this.i18n.t(CHANNEL_WORD[other]) }) });
    }
    return out;
  }

  toggle(): void {
    if (this.open) {
      this.open = false;
      return;
    }
    this.error = null;
    this.noConsent = false;
    this.success = null;
    this.open = true;
    // Always reload so the "(preferred)" label matches what the server will use.
    this.prefs = null;
    this.options = [];
    this.loadingPrefs = true;
    this.notifications.preferences(this.patientId).subscribe({
      next: p => {
        this.prefs = p;
        this.options = this.buildOptions(p);
        this.loadingPrefs = false;
        this.focusFirst();
      },
      error: err => {
        this.loadingPrefs = false;
        this.open = false;
        this.error = this.errors.text(err, 'sendLink.error.prefs');
      }
    });
  }

  onMenuKey(e: KeyboardEvent): void {
    const items = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.send-link__item'));
    if (!items.length) {
      return;
    }
    const i = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (e.key === 'ArrowDown') {
      next = (i + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      next = (i - 1 + items.length) % items.length;
    } else {
      return;
    }
    e.preventDefault();
    items[next].focus();
  }

  private focusFirst(): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.send-link__item')?.focus());
  }

  send(o: ChannelOption): void {
    this.open = false;
    this.busy = true;
    this.error = null;
    this.noConsent = false;
    this.success = null;
    const call = this.kind === 'follow-up'
      ? this.notifications.sendFollowUpLink(this.targetId, o.channel)
      : this.notifications.sendAppointmentLink(this.targetId, o.channel);
    call.subscribe({
      next: n => {
        this.busy = false;
        this.success = this.i18n.t('sendLink.queued', { channel: this.i18n.t(CHANNEL_WORD[n.channel]), recipient: n.recipientMasked ?? this.i18n.t('sendLink.thePatient') });
        this.sent.emit(n);
      },
      error: err => {
        this.busy = false;
        this.error = this.messageFor(err);
      }
    });
  }

  private messageFor(err: unknown): string {
    this.noConsent = apiErrorOf(err)?.error === 'NO_CONSENT';
    // PRIV-A-06: no live link (revoked) and the desk cannot create one: tell it who can
    if (apiErrorOf(err)?.error === 'LINK_UNAVAILABLE' && !this.permissions.can('CLINICAL_READ')) {
      return this.i18n.t('accessLink.revokedNoReissue');
    }
    return this.errors.text(err, 'sendLink.error.send');
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open) {
      this.open = false;
      this.host.nativeElement.querySelector<HTMLElement>('.send-link__btn')?.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: Event): void {
    if (this.open && !this.host.nativeElement.contains(e.target as Node)) {
      this.open = false;
    }
  }
}
