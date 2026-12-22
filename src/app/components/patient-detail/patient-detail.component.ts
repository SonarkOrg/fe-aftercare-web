import { Component, ElementRef, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { NotificationService } from '../../Services/Notification.service';
import { AlertService } from '../../Services/Alert.service';
import { AppointmentService } from '../../Services/Appointment.service';
import { AccessLinkService } from '../../Services/AccessLink.service';
import { FollowUpService } from '../../Services/FollowUp.service';
import { MessageService } from '../../Services/Message.service';
import { PatientService } from '../../Services/Patient.service';
import { PatientDeskService } from '../../Services/PatientDesk.service';
import { PatientFileService } from '../../Services/PatientFile.service';
import { QuestionnaireDefinitionService } from '../../Services/QuestionnaireDefinition.service';
import { Permissions } from '../../auth/permissions.service';
import { ContactPreferences } from '../../models/notification.model';
import { FhirQuestionnaire } from '../../fhir/fhir.model';
import { answerOf } from '../../fhir/fhir.util';
import { ApiErrorsService } from '../../i18n/api-errors';
import { apiErrorOf } from '../../models/api-error.model';
import { RestrictedState } from '../../models/restriction.model';
import { RestrictionSignalService } from '../../Services/RestrictionSignal.service';
import { alertQuestion } from '../../i18n/content';
import { enumKey } from '../../i18n/enum-key';
import { fmtClock, fmtDate } from '../../i18n/format';
import { I18nService } from '../../i18n/i18n.service';
import { Lang, TKey } from '../../i18n/i18n.types';
import { Alert } from '../../models/alert.model';
import { Permission } from '../../models/me.model';
import { alertAnswer, alertDay, isMissed } from '../../shared/alert.util';
import { Appointment } from '../../models/appointment.model';
import { CheckIn, FollowUp, FollowUpWithCode } from '../../models/follow-up.model';
import { CareTeamMember, PatientMedical } from '../../models/medical.model';
import { DuplicateFlag } from '../../models/arrival.model';
import { Patient } from '../../models/patient.model';
import { PatientEditResult } from '../patient-file/patient-edit/patient-edit.component';
import { QuestionnaireDefinitionDetail } from '../../models/questionnaire-definition.model';
import { SeriesPoint } from '../../shared/care.model';
import { ageOn } from '../../shared/age.util';
import { businessNow, businessToday, relativeDay } from '../../shared/link.util';
import {
  PAIN_LINK, TEMPERATURE_LINK, alertThreshold, buildSeries, chartTodayDay, computeStatus, followUpDay
} from '../../shared/patient-status';
import { ChipSpec, appointmentChip, patientStatusChip, reasonChip, severityChip, staffActiveChip } from '../../shared/status';
import { ThresholdState } from '../../shared/trend-chart/trend-chart.component';
import { PageTitleService } from '../../shell/page-title.service';
import { PatientCommunicationsComponent } from '../patient-file/patient-communications/patient-communications.component';

export type ProfileTab = 'overview' | 'medical' | 'contacts' | 'timeline' | 'documents' | 'messages' | 'checkins' | 'alerts' | 'appointments' | 'communications' | 'restrictions' | 'audit';
const TABS: ProfileTab[] = ['overview', 'medical', 'contacts', 'timeline', 'documents', 'messages', 'checkins', 'alerts', 'appointments', 'communications', 'restrictions', 'audit'];

/** What each tab needs. Tabs without an entry are always shown. */
const TAB_PERMISSION: Partial<Record<ProfileTab, Permission>> = {
  contacts: 'PATIENT_READ', appointments: 'APPOINTMENT_READ', audit: 'AUDIT_READ',
  medical: 'CLINICAL_READ', timeline: 'CLINICAL_READ', documents: 'CLINICAL_READ', messages: 'CLINICAL_READ', checkins: 'CLINICAL_READ', alerts: 'CLINICAL_READ',
  restrictions: 'RESTRICTION_MANAGE', // PRIV-A-07: LRSSS art. 7
  communications: 'CLINICAL_READ' // PRIV-A-25: the art. 265 register of what left the clinic
};

export interface ChartSpec { linkId: string; label: TKey; unit: string; domain: [number, number] | 'auto'; points: SeriesPoint[]; threshold: number | null }

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-patient-detail',
    templateUrl: './patient-detail.component.html',
    standalone: false
})
export class PatientDetailComponent implements OnInit, OnDestroy {
  patientId = 0;
  private querySub?: Subscription;
  private restrictedSub?: Subscription;
  patient: Patient | null = null;
  followUps: FollowUp[] = [];
  checkIns: CheckIn[] = [];
  alerts: Alert[] = [];
  appointments: Appointment[] = [];
  loading = true;
  notFound = false;
  errorMessage: string | null = null;
  /** A 403 RESTRICTED on any read of the file (PRIV-A-07): the neutral panel, with the emergency access when offered. */
  restricted: RestrictedState | null = null;
  /** « Accès d'urgence accordé pour 60 minutes… » (role=status). */
  restrictNotice: string | null = null;
  actionError: string | null = null;
  /** Result of « Révoquer le lien » (role=status). */
  linkNotice: string | null = null;
  accessCode: string | null = null;
  /** The follow-up the shown code belongs to (a copy is reported against it, A-44). */
  accessCodeFollowUpId: number | null = null;
  expanded = new Set<number>();
  defs: Record<number, FhirQuestionnaire> = {};
  relativeDay = relativeDay;
  severityChip = severityChip;
  inactiveChip = staffActiveChip(false);
  appointmentChip = appointmentChip;
  /** Whether the alert thresholds behind the charts loaded, are loading, or failed. */
  thresholdState: ThresholdState = 'loading';
  today = businessToday();
  tab: ProfileTab = 'overview';
  /** CLINICAL_READ: the follow-up, check-ins, alerts, medical file, timeline, documents and messages. */
  clinical = false;
  prefs: ContactPreferences | null = null;
  /** The "Edit details" drawer. */
  editPatient: Patient | null = null;
  editTrigger: HTMLElement | null = null;
  editNotice: string | null = null;
  /** `?edit=1` (from the Arrivals fix panel): open the drawer once the file is loaded, then drop the parameter. */
  private editRequested = false;
  /** The OPEN duplicate flag naming this patient, if any (GET /patients/{id}/duplicate-flags). */
  duplicateFlag: DuplicateFlag | null = null;
  readonly duplicateChip: ChipSpec = reasonChip('POSSIBLE_DUPLICATE')!;
  private editNoticeTimer?: ReturnType<typeof setTimeout>;
  question = (a: Alert) => alertQuestion(a, this.i18n.lang, k => this.i18n.t(k));
  answer = (a: Alert) => alertAnswer(a, this.i18n.lang, k => this.i18n.t(k));
  alertDay = alertDay;
  isMissed = isMissed;
  /** Tabs opened at least once: their content is created on first open and kept (hidden) afterwards. */
  visited = new Set<ProfileTab>(['overview']);
  medical: PatientMedical | null = null;
  medicalError = false;
  careTeam: CareTeamMember[] = [];
  unreadMessages = 0;
  def: QuestionnaireDefinitionDetail | null = null;
  charts: ChartSpec[] = [];
  chartTotal = 7;
  chartToday: number | null = null;
  painThreshold: number | null = null;

  @ViewChildren('tabBtn') tabButtons?: QueryList<ElementRef<HTMLButtonElement>>;

  constructor(
    private route: ActivatedRoute,
    private patients: PatientService,
    private followUpService: FollowUpService,
    private accessLinks: AccessLinkService,
    private alertService: AlertService,
    private appointmentService: AppointmentService,
    private definitions: QuestionnaireDefinitionService,
    private files: PatientFileService,
    private desk: PatientDeskService,
    private messages: MessageService,
    private router: Router,
    private titles: PageTitleService,
    public permissions: Permissions,
    private notifications: NotificationService,
    public i18n: I18nService,
    private errors: ApiErrorsService,
    private restrictionSignal: RestrictionSignalService
  ) {}

  get formLang(): Lang {
    return this.i18n.lang === 'en' ? 'en' : 'fr';
  }

  genderLabel(g: string | null): string {
    switch (g) {
      case 'male': return this.i18n.t('patients.form.male');
      case 'female': return this.i18n.t('patients.form.female');
      case 'x': return this.i18n.t('patients.form.genderX');
      case 'undisclosed': return this.i18n.t('patients.form.genderUndisclosed');
      default: return g ?? '';
    }
  }

  /** The tabs this member may open (hidden, not disabled). */
  get visibleTabs(): ProfileTab[] {
    return TABS.filter(t => !TAB_PERMISSION[t] || this.permissions.can(TAB_PERMISSION[t]!));
  }

  show(t: ProfileTab): boolean {
    return this.visibleTabs.includes(t);
  }

  ngOnInit(): void {
    this.patientId = Number(this.route.snapshot.paramMap.get('id'));
    this.clinical = this.permissions.can('CLINICAL_READ');
    const t = this.route.snapshot.queryParamMap?.get('tab') as ProfileTab | null;
    if (t && this.visibleTabs.includes(t)) {
      this.tab = t;
      this.visited.add(t);
    }
    // "Open Contacts" links change ?tab= while this page is already shown
    this.editRequested = this.route.snapshot.queryParamMap?.get('edit') === '1';
    this.querySub = this.route.queryParamMap?.subscribe(q => {
      if (q.get('edit') === '1') {
        this.editRequested = true;
        this.openRequestedEdit();
      }
      const next = q.get('tab') as ProfileTab | null;
      if (next && next !== this.tab && this.visibleTabs.includes(next)) {
        this.tab = next;
        this.visited.add(next);
      }
    });
    // a section-only restriction refuses single tabs (messages, documents…): the HTTP layer tells us, whichever tab asked
    this.restrictedSub = this.restrictionSignal.restricted$.subscribe(s => {
      if (s.patientId === null || s.patientId === this.patientId) {
        this.restricted = s.state;
        this.restrictNotice = null;
      }
    });
    this.reload();
    this.loadFile();
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
    this.restrictedSub?.unsubscribe();
    clearTimeout(this.editNoticeTimer);
  }

  /* ---------- edit details ---------- */

  openEdit(trigger: HTMLElement | null): void {
    if (!this.patient) {
      return;
    }
    this.editTrigger = trigger;
    this.editPatient = { ...this.patient, dateOfBirth: this.patient.dateOfBirth ?? this.medical?.dateOfBirth ?? null };
  }

  /** Opens the drawer once for `?edit=1` (when the member may edit), then removes the parameter so a reload does not reopen it. */
  private openRequestedEdit(): void {
    if (!this.editRequested || !this.patient) {
      return;
    }
    this.editRequested = false;
    if (this.permissions.can('PATIENT_WRITE')) {
      this.openEdit(null);
    }
    this.router.navigate([], { relativeTo: this.route, queryParams: { edit: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /* ---------- export the file (PRIV-A-11, CLINICAL_READ) ---------- */

  exportOpen = false;
  exportTrigger: HTMLElement | null = null;
  @ViewChild(PatientCommunicationsComponent) communicationsTab?: PatientCommunicationsComponent;

  openExport(trigger: HTMLElement | null): void {
    this.exportTrigger = trigger;
    this.exportOpen = true;
  }

  /** A third-party export adds a register entry: refresh the register when its tab has been opened (else it loads on first open). */
  onExportRegistered(): void {
    this.communicationsTab?.load();
  }

  /* ---------- destroy the file (PRIV-A-10, PATIENT_DELETE) ---------- */

  destroyOpen = false;
  destroyTrigger: HTMLElement | null = null;

  openDestroy(trigger: HTMLElement | null): void {
    this.destroyTrigger = trigger;
    this.destroyOpen = true;
  }

  closeEdit(): void {
    this.editPatient = null;
  }

  onEditSaved(r: PatientEditResult): void {
    // the server answers with the demographics only: keep the follow-up and alert fields the page already had
    this.patient = { ...this.patient, ...r.patient, activeFollowUp: this.patient?.activeFollowUp, unresolvedAlertCount: this.patient?.unresolvedAlertCount };
    this.titles.setText(`${r.patient.firstName} ${r.patient.lastName}`);
    if (this.medical) {
      this.medical = { ...this.medical, dateOfBirth: r.patient.dateOfBirth ?? null };
    }
    if (r.prefs) {
      this.prefs = r.prefs;
      this.notifications.notifyPrefsChanged(r.prefs);
    }
    this.editNotice = r.contactChanged && r.prefs
      ? this.i18n.t('pf.edit.savedConsent', { consent: this.i18n.t(`pd.notif.consent.${r.prefs.contactConsent}` as TKey) })
      : this.i18n.t('pf.edit.saved');
    clearTimeout(this.editNoticeTimer);
    this.editNoticeTimer = setTimeout(() => (this.editNotice = null), 8000);
  }

  clearDuplicateFlag(): void {
    const flag = this.duplicateFlag;
    if (!flag) {
      return;
    }
    this.actionError = null;
    this.desk.clearDuplicateFlag(this.patientId, flag.id).subscribe({
      next: () => (this.duplicateFlag = null),
      error: err => (this.actionError = this.errors.text(err, 'pd.error.clearDuplicate'))
    });
  }

  /* ---------- null-safe contact lines (a patient may have only a first and a last name) ---------- */

  /** « city, state » with whichever part exists. */
  get cityLine(): string {
    const a = this.patient?.address;
    return [a?.city, a?.state].filter(Boolean).join(', ');
  }

  /** « city, state zip » for the contact card, « — » when there is no address at all. */
  get addressLine(): string {
    const a = this.patient?.address;
    const line = [this.cityLine, a?.zip].filter(Boolean).join(' ');
    return line || '—';
  }

  /** The text part of the hero line (gender, age, place); phone and e-mail are links, added after it by the template. */
  get heroText(): string {
    const parts: string[] = [];
    const g = this.genderLabel(this.patient?.gender ?? null);
    const dob = this.dob;
    if (g || (this.age !== null && dob)) {
      parts.push(g + (this.age !== null && dob ? `${g ? ' · ' : ''}${this.i18n.t('pd.hero.age', { age: this.age, date: this.dobLabel(dob) })}` : ''));
    }
    if (this.cityLine) {
      parts.push(this.cityLine);
    }
    return parts.join(' · ');
  }

  /** A link was queued from the follow-up card: refresh any open notification history. */
  onLinkSent(): void {
    this.notifications.notifySent(this.patientId);
  }

  /** Medical summary (writes the "file viewed" audit row, so once per visit, not on reload), care team and unread messages. */
  loadFile(): void {
    this.medicalError = false;
    if (this.clinical) {
      this.files.medical(this.patientId).subscribe({
        next: m => (this.medical = m),
        error: err => {
          this.medicalError = true;
          this.noteRestricted(err);
        }
      });
    } else if (this.permissions.can('PATIENT_READ')) {
      this.notifications.preferences(this.patientId).subscribe({ next: p => (this.prefs = p), error: () => { /* the summary line just stays out */ } });
    }
    if (this.permissions.can('PATIENT_READ')) {
      const id = this.patientId;
      this.desk.duplicateFlagsOf(id).subscribe({
        next: flags => (this.duplicateFlag = flags.find(f => f.a.id === id || f.b.id === id) ?? null),
        error: () => { /* no chip */ }
      });
    }
    this.files.careTeam(this.patientId).subscribe({ next: c => (this.careTeam = c), error: () => { /* the card shows its empty state */ } });
    // the inbox carries the unread count: opening the thread here would write a "messages viewed" audit row
    if (!this.clinical) {
      return;
    }
    const pid = this.patientId;
    this.messages.inbox().subscribe({
      next: list => (this.unreadMessages = list.find(c => c.patientId === pid)?.unreadCount ?? 0),
      error: () => { /* no count on the tab */ }
    });
  }

  /* ---------- hero ---------- */

  get age(): number | null {
    return ageOn(this.medical?.dateOfBirth ?? this.patient?.dateOfBirth, this.today);
  }

  get dob(): string | null {
    return this.medical?.dateOfBirth ?? this.patient?.dateOfBirth ?? null;
  }

  dobLabel(d: string): string {
    return fmtDate(d, 'date', this.i18n.lang);
  }

  /** Allergy chip in the hero: severe ones by name, otherwise a count; nothing when none are recorded. */
  get allergyChip(): { spec: ChipSpec; title: string } | null {
    const all = this.medical?.allergies ?? [];
    if (!all.length) {
      return null;
    }
    const severe = all.filter(a => a.severity === 'SEVERE');
    const title = all.map(a => a.substance).join(', ');
    if (severe.length === 1) {
      return { spec: { tone: 'critical', glyph: '▲', label: { key: 'pd.allergy.one', params: { substance: severe[0].substance } } }, title };
    }
    if (severe.length > 1) {
      return { spec: { tone: 'critical', glyph: '▲', label: { key: 'pd.allergy.count', params: { count: severe.length } } }, title };
    }
    return { spec: { tone: 'warning', glyph: '●', label: { key: 'pd.allergy.count', params: { count: all.length } } }, title };
  }

  tabCount(t: ProfileTab): number {
    switch (t) {
      case 'messages': return this.unreadMessages;
      case 'checkins': return this.checkIns.length;
      case 'alerts': return this.unresolved.length;
      case 'appointments': return this.appointments.length;
      default: return 0;
    }
  }

  initialsOf(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('');
  }

  tabLabel(t: ProfileTab): string {
    return this.i18n.t(`pd.tab.${t}` as TKey);
  }

  /* ---------- derived data ---------- */

  /** The follow-up the charts describe: the current one, else the most recent. */
  get chartFollowUp(): FollowUp | undefined {
    return this.current ?? [...this.followUps].sort((a, b) => b.dischargeDate.localeCompare(a.dischargeDate) || b.id - a.id)[0];
  }

  get currentCheckIns(): CheckIn[] {
    const f = this.current;
    return f ? this.checkIns.filter(c => c.followUpId === f.id) : [];
  }

  get unresolved(): Alert[] {
    return this.alerts.filter(a => a.status === 'OPEN' || a.status === 'ACKNOWLEDGED');
  }

  get openHigh(): number {
    return this.alerts.filter(a => a.status === 'OPEN' && a.severity === 'HIGH').length;
  }

  get statusChip(): ChipSpec {
    return patientStatusChip(computeStatus({ followUp: this.current, alerts: this.alerts, checkIns: this.currentCheckIns, today: this.today }).status);
  }

  get day() {
    return followUpDay(this.current, this.today);
  }

  get lastCheckInDate(): string | null {
    return this.checkIns.reduce<string | null>((m, c) => (m === null || c.checkInDate > m ? c.checkInDate : m), null);
  }

  get nextAppointment(): Appointment | null {
    const now = businessNow();
    return this.appointments
      .filter(a => ['SCHEDULED', 'READY', 'NEEDS_REVIEW'].includes(a.status) && a.scheduledAt >= now)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0] ?? null;
  }

  /** "Reminders: consent granted, SMS, French" for the overview of members without clinical access. */
  get reminderSummary(): string | null {
    const p = this.prefs;
    if (!p) {
      return null;
    }
    return this.i18n.t('pd.notif.summary', {
      consent: this.i18n.t(`pd.notif.consent.${p.contactConsent}` as TKey),
      channel: this.i18n.t(`sendLink.channel.${p.preferredChannel}` as TKey),
      language: this.i18n.t(`pd.notif.lang.${p.effectiveLanguage}` as TKey)
    });
  }

  /** Upcoming open appointments (the overview card for members without clinical access). */
  get upcoming(): Appointment[] {
    const now = businessNow();
    return this.appointments
      .filter(a => ['SCHEDULED', 'READY', 'NEEDS_REVIEW'].includes(a.status) && a.scheduledAt >= now)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
      .slice(0, 3);
  }

  get recentAlerts(): Alert[] {
    return this.unresolved.slice(0, 3);
  }

  get checkInCount(): number {
    return this.checkIns.length;
  }

  private recomputeCharts(): void {
    const f = this.chartFollowUp;
    this.charts = [];
    if (!f) {
      return;
    }
    const rules = this.def?.rules ?? [];
    const items = new Set((this.def?.questionnaire.item ?? []).map(i => i.linkId));
    const mine = this.checkIns.filter(c => c.followUpId === f.id);
    const specs: ChartSpec[] = [];
    if (!this.def || items.has(PAIN_LINK)) {
      specs.push({ linkId: PAIN_LINK, label: 'dashboard.critical.pain', unit: '', domain: [0, 10], points: buildSeries(f, mine, PAIN_LINK), threshold: alertThreshold(rules, PAIN_LINK) });
    }
    if (this.def && items.has(TEMPERATURE_LINK)) {
      specs.push({ linkId: TEMPERATURE_LINK, label: 'pd.chart.temperature', unit: '°C', domain: 'auto', points: buildSeries(f, mine, TEMPERATURE_LINK), threshold: alertThreshold(rules, TEMPERATURE_LINK) });
    }
    this.charts = specs;
    this.painThreshold = alertThreshold(rules, PAIN_LINK);
    this.chartTotal = f.durationDays;
    this.chartToday = chartTodayDay(f, mine.some(c => c.checkInDate === this.today), this.today);
  }

  numeric(c: CheckIn, linkId: string): number | null {
    const v = answerOf(c.response, linkId);
    return typeof v === 'number' ? v : null;
  }

  painAlert(c: CheckIn): boolean {
    const v = this.numeric(c, PAIN_LINK);
    return v !== null && this.painThreshold !== null && v >= this.painThreshold;
  }

  /* ---------- tabs ---------- */

  selectTab(t: ProfileTab, focus = false): void {
    this.tab = t;
    this.visited.add(t);
    this.router.navigate([], { queryParams: { tab: t === 'overview' ? null : t }, queryParamsHandling: 'merge', replaceUrl: true });
    if (focus) {
      setTimeout(() => this.tabButtons?.get(this.visibleTabs.indexOf(t))?.nativeElement.focus());
    }
  }

  onTabKey(e: KeyboardEvent): void {
    const tabs = this.visibleTabs;
    const i = Math.max(0, tabs.indexOf(this.tab));
    let next = -1;
    switch (e.key) {
      case 'ArrowRight': next = (i + 1) % tabs.length; break;
      case 'ArrowLeft': next = (i + tabs.length - 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
    }
    if (next >= 0) {
      e.preventDefault();
      this.selectTab(tabs[next], true);
    }
  }

  get current(): FollowUp | undefined {
    return this.followUps.find(f => f.status !== 'CLOSED');
  }

  get canEnroll(): boolean {
    const c = this.current;
    return !c || c.status === 'EXPIRED';
  }

  reload(): void {
    const clinical = this.clinical;
    forkJoin({
      patient: this.patients.getPatient(this.patientId),
      followUps: clinical ? this.followUpService.listForPatient(this.patientId) : of<FollowUp[]>([]),
      checkIns: clinical ? this.followUpService.checkInsForPatient(this.patientId) : of<CheckIn[]>([]),
      alerts: clinical ? this.alertService.listForPatient(this.patientId) : of<Alert[]>([]),
      appointments: this.permissions.can('APPOINTMENT_READ') ? this.appointmentService.listForPatient(this.patientId) : of<Appointment[]>([])
    }).subscribe({
      next: r => {
        this.patient = r.patient;
        this.followUps = r.followUps;
        this.checkIns = r.checkIns;
        this.alerts = r.alerts;
        this.appointments = r.appointments;
        this.loading = false;
        this.titles.setText(`${r.patient.firstName} ${r.patient.lastName}`);
        this.recomputeCharts();
        this.loadDefinition();
        this.openRequestedEdit();
      },
      error: err => {
        this.loading = false;
        if (this.noteRestricted(err)) {
          return;
        }
        if (err?.status === 404) {
          this.notFound = true;
        } else {
          this.errorMessage = this.errors.text(err, 'pd.error.load');
        }
      }
    });
  }

  /** True (and the panel is shown) when the API refused with RESTRICTED. */
  private noteRestricted(err: unknown): boolean {
    const api = apiErrorOf(err);
    if (api?.error !== 'RESTRICTED') {
      return false;
    }
    this.restricted = { sections: api.details?.sections ?? [], overridable: api.details?.overridable === true };
    this.restrictNotice = null;
    return true;
  }

  /** Emergency access granted (60 minutes): say so, then read the file again. */
  onOverridden(): void {
    this.restricted = null;
    this.restrictNotice = this.i18n.t('restrict.override.done');
    this.visited = new Set<ProfileTab>(['overview', this.tab]); // tabs that failed are created again and read the file anew
    this.loading = true;
    this.reload();
    this.loadFile();
  }

  private loadDefinition(): void {
    const f = this.chartFollowUp;
    if (!f) {
      this.def = null;
      this.thresholdState = 'known';
      return;
    }
    this.thresholdState = 'loading';
    this.definitions.get(f.questionnaireDefinitionId).subscribe({
      next: d => {
        this.def = d;
        this.thresholdState = 'known';
        this.recomputeCharts();
      },
      error: () => {
        this.thresholdState = 'failed'; // charts render without thresholds and say so
        console.warn('Could not load the form definition; charts are shown without alert thresholds.');
      }
    });
  }

  onEnrolled(res: FollowUpWithCode): void {
    this.accessCode = res.accessCode;
    this.accessCodeFollowUpId = res.followUp.id;
    this.reload();
  }

  regenerate(f: FollowUp): void {
    if (!window.confirm(this.i18n.t('dashboard.confirmNewLink'))) {
      return;
    }
    this.actionError = null;
    this.followUpService.regenerateCode(f.id).subscribe({
      next: res => {
        this.accessCode = res.accessCode;
        this.accessCodeFollowUpId = f.id;
        this.reload();
      },
      error: err => (this.actionError = this.errors.text(err, 'pd.error.regenerate'))
    });
  }

  /** PRIV-A-06: kill the follow-up link now, without sending a new one. */
  revokeLink(f: FollowUp): void {
    if (!window.confirm(this.i18n.t('accessLink.revokeConfirm'))) {
      return;
    }
    this.actionError = null;
    this.linkNotice = null;
    this.accessLinks.revokeFollowUp(f.id).subscribe({
      next: res => {
        this.accessCode = null;
        this.accessCodeFollowUpId = null;
        this.linkNotice = this.i18n.t(res.revoked > 1 ? 'accessLink.revokedCount' : 'accessLink.revoked', { n: res.revoked });
      },
      error: err => (this.actionError = this.errors.text(err, 'pd.error.regenerate'))
    });
  }

  close(f: FollowUp): void {
    if (!window.confirm(this.i18n.t('pd.confirmClose'))) {
      return;
    }
    this.actionError = null;
    this.followUpService.close(f.id).subscribe({
      next: () => {
        this.accessCode = null;
        this.accessCodeFollowUpId = null;
        this.reload();
      },
      error: err => (this.actionError = this.errors.text(err, 'pd.error.close'))
    });
  }

  toggle(c: CheckIn): void {
    if (this.expanded.has(c.id)) {
      this.expanded.delete(c.id);
      return;
    }
    this.expanded.add(c.id);
    const defId = c.questionnaireDefinitionId;
    if (!this.defs[defId]) {
      this.definitions.get(defId).subscribe({
        next: d => (this.defs[defId] = d.questionnaire),
        error: () => (this.actionError = this.i18n.t('appt.error.definition'))
      });
    }
  }

  date(a: Appointment): string {
    return a.scheduledAt.substring(0, 10);
  }

  time(a: Appointment): string {
    return fmtClock(a.scheduledAt.substring(11, 16), this.i18n.lang);
  }
}
