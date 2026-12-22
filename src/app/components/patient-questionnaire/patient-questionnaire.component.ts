import { Component, ElementRef, HostListener, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PublicMessageService } from '../../Services/PublicMessage.service';
import { PublicQuestionnaireService } from '../../Services/PublicQuestionnaire.service';
import { FhirQuestionnaireResponse } from '../../fhir/fhir.model';
import { localize } from '../../fhir/fhir.util';
import { PublicSession } from '../../models/public-session.model';
import { PatientLang, QUESTIONNAIRE_TEXT, QuestionnaireText } from './patient-questionnaire.i18n';
import { PATIENT_MESSAGES_TEXT, PatientMessagesText } from './patient-messages/patient-messages.i18n';

export type PqTab = 'questionnaire' | 'messages';
export type PageState = 'loading' | 'invalid' | 'form' | 'submitting' | 'done' | 'already' | 'error';

const LANG_KEY = 'aftercare.lang';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-patient-questionnaire',
    templateUrl: './patient-questionnaire.component.html',
    standalone: false
})
export class PatientQuestionnaireComponent implements OnInit {
  code = '';
  lang: PatientLang = 'fr';
  state: PageState = 'loading';
  session: PublicSession | null = null;
  current: FhirQuestionnaireResponse | null = null;
  errorKey: 'error' | 'validationError' = 'error';
  /** True when the error came from submitting (the form stays visible so answers are kept). */
  submitFailed = false;
  tab: PqTab = 'questionnaire';
  /** Unread clinic messages, shown on the Messages tab. */
  unread = 0;

  /** A ?tab=messages deep link opened in a hidden document (a link scanner): wait until a person sees the page. */
  private pendingMessagesTab = false;

  @ViewChild('statusMsg') statusMsg?: ElementRef<HTMLElement>;

  constructor(private route: ActivatedRoute, private service: PublicQuestionnaireService, private messages: PublicMessageService) {}

  get t(): QuestionnaireText {
    return QUESTIONNAIRE_TEXT[this.lang];
  }

  get mt(): PatientMessagesText {
    return PATIENT_MESSAGES_TEXT[this.lang];
  }

  get formVisible(): boolean {
    return !!this.session && (this.state === 'form' || this.state === 'submitting' || (this.state === 'error' && this.submitFailed));
  }

  get isCheckin(): boolean {
    return this.session?.kind === 'FOLLOW_UP_CHECKIN';
  }

  /** False when the link does not open the message thread (A-44); an old payload without the member counts as true. */
  get messagesEnabled(): boolean {
    return this.session?.messagesEnabled !== false;
  }

  get tabsVisible(): boolean {
    return this.state !== 'loading' && this.state !== 'invalid' && this.messagesEnabled;
  }

  get title(): string {
    const q = this.session?.questionnaire;
    return q ? localize(q.title, q._title, this.lang) : '';
  }

  ngOnInit(): void {
    try {
      const stored = localStorage.getItem(LANG_KEY);
      if (stored === 'fr' || stored === 'en') {
        this.lang = stored;
      }
    } catch {
      // storage unavailable: keep the default
    }
    document.documentElement.lang = this.lang;
    this.code = this.route.snapshot.paramMap.get('code') ?? '';
    if (this.route.snapshot.queryParamMap?.get('tab') === 'messages') {
      if (document.visibilityState === 'visible') {
        this.tab = 'messages';
      } else {
        this.pendingMessagesTab = true;
      }
    }
    this.load();
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (this.pendingMessagesTab && document.visibilityState === 'visible') {
      this.pendingMessagesTab = false;
      if (this.tabsVisible) {
        this.unread = 0;
        this.selectTab('messages');
      }
    }
  }

  toggleLang(): void {
    this.lang = this.lang === 'fr' ? 'en' : 'fr';
    document.documentElement.lang = this.lang;
    try {
      localStorage.setItem(LANG_KEY, this.lang);
    } catch {
      // ignore
    }
  }

  load(): void {
    this.state = 'loading';
    this.submitFailed = false;
    this.service.get(this.code).subscribe({
      next: s => {
        this.session = s;
        this.current = null;
        this.state = s.submitted ? 'already' : 'form';
        if (s.messagesEnabled === false) {
          // This link never opens the thread: no tab, no count, and a ?tab=messages deep link stays on the questionnaire.
          this.tab = 'questionnaire';
          this.pendingMessagesTab = false;
          this.unread = 0;
        }
        if (s.submitted) {
          this.focusStatus();
        }
        // Unread badge for the Messages tab through a count-only call (never the thread itself); a failure is
        // ignored (the tab still shows). When the page opens on the Messages tab that view loads the thread.
        if (this.tab !== 'messages' && s.messagesEnabled !== false) {
          this.messages.unreadCount(this.code).subscribe({ next: c => (this.unread = this.tab === 'messages' ? 0 : c.unreadCount), error: () => { /* ignore */ } });
        }
      },
      error: err => {
        this.state = err?.status === 404 ? 'invalid' : 'error';
        if (this.state === 'invalid') {
          this.focusStatus();
        }
      }
    });
  }

  submit(): void {
    if (this.current === null || !this.formVisible || this.state === 'submitting') {
      return;
    }
    this.state = 'submitting';
    this.submitFailed = false;
    this.service.submit(this.code, this.current).subscribe({
      next: () => {
        this.state = 'done';
        this.focusStatus();
      },
      error: err => {
        if (err?.status === 409) {
          this.state = 'already';
          this.focusStatus();
        } else if (err?.status === 404) {
          this.state = 'invalid';
          this.focusStatus();
        } else {
          this.errorKey = err?.status === 400 ? 'validationError' : 'error';
          this.submitFailed = true;
          this.state = 'error';
        }
      }
    });
  }

  selectTab(t: PqTab, focus = false): void {
    this.pendingMessagesTab = false;
    this.tab = t;
    if (focus) {
      setTimeout(() => document.getElementById('pq-tab-' + t)?.focus());
    }
  }

  onTabKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      this.selectTab(e.key === 'Home' ? 'questionnaire' : e.key === 'End' ? 'messages' : this.tab === 'messages' ? 'questionnaire' : 'messages', true);
    }
  }

  /** The messages view found the link invalid (404): same page state as an invalid questionnaire link. */
  onMessagesInvalid(): void {
    this.state = 'invalid';
    this.focusStatus();
  }

  /** Moves focus to the status message once it has rendered (done / already / invalid). */
  private focusStatus(): void {
    setTimeout(() => this.statusMsg?.nativeElement.focus());
  }

  /** After a failed submit go back to the form (answers kept); otherwise reload the session. */
  retry(): void {
    if (this.submitFailed) {
      this.submitFailed = false;
      this.state = 'form';
      return;
    }
    this.errorKey = 'error';
    this.load();
  }
}
