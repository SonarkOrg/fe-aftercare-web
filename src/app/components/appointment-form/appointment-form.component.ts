import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { switchMap, tap } from 'rxjs';
import { AppointmentService } from '../../Services/Appointment.service';
import { PatientDeskService } from '../../Services/PatientDesk.service';
import { NotificationService } from '../../Services/Notification.service';
import { PatientService } from '../../Services/Patient.service';
import { ApiErrorsService } from '../../i18n/api-errors';
import { I18nService } from '../../i18n/i18n.service';
import { TKey } from '../../i18n/i18n.types';
import { apiErrorOf } from '../../models/api-error.model';
import { Appointment, AppointmentType, AppointmentWithCode } from '../../models/appointment.model';
import { Specialty } from '../../models/follow-up.model';
import { PatientListItem } from '../../models/patient.model';
import { businessToday } from '../../shared/link.util';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-appointment-form',
    templateUrl: './appointment-form.component.html',
    standalone: false
})
export class AppointmentFormComponent implements OnInit, OnDestroy {
  editId: number | null = null;
  loaded = this.editId === null;
  patientId: number | null = null;
  /** The chosen patient (one row of GET /patients): it carries the consent state the form asks about. */
  selectedPatient: PatientListItem | null = null;
  /** Type-ahead (PRIV-A-03): the box text, the open list and the highlighted option. */
  patientQuery = '';
  results: PatientListItem[] = [];
  listOpen = false;
  activeIdx = -1;
  /** '' | 'min' | 'none' | 'found': what the status line under the box says. */
  searchState: '' | 'min' | 'none' | 'found' = '';
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;
  static readonly SEARCH_DEBOUNCE_MS = 300;
  static readonly RESULTS = 10;
  type: AppointmentType = 'GENERAL_CONSULT';
  specialty: Specialty = 'VISCERAL_SURGERY';
  date = businessToday();
  time = '08:00';
  durationMinutes = 30;
  location = '';
  clinician = '';

  types: AppointmentType[] = ['PRE_OP_CONSULT', 'SURGERY', 'POST_OP_FOLLOWUP', 'GENERAL_CONSULT'];
  specialties: Specialty[] = ['VISCERAL_SURGERY', 'ORTHOPEDIC_SURGERY'];

  /** Create mode, patient with consent still UNKNOWN: the answer given at the desk (§7.9). UNKNOWN = "not asked yet". */
  consentChoice: 'UNKNOWN' | 'GRANTED' | 'WITHDRAWN' = 'UNKNOWN';

  saving = false;
  error: string | null = null;
  fieldErrors: Record<string, string> = {};
  created: AppointmentWithCode | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private appointments: AppointmentService,
    private patientService: PatientService,
    private desk: PatientDeskService,
    private notifications: NotificationService,
    private i18n: I18nService,
    private errors: ApiErrorsService
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editId = Number(id);
      this.loaded = false;
      this.appointments.get(this.editId).subscribe({
        next: a => this.fill(a),
        error: err => (this.error = this.errors.text(err, 'apptForm.error.loadAppt'))
      });
    }
    const pid = this.route.snapshot.queryParamMap.get('patientId');
    if (pid && Number(pid) > 0) {
      this.patientId = Number(pid);
      this.fetchSelected(this.patientId);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  /** The patient of a patient file link or of the appointment being edited: one row by id, never the directory. */
  private fetchSelected(id: number): void {
    this.patientService.list({ ids: [id], size: 100 }).subscribe({
      next: res => {
        const p = res.items.find(x => x.id === id) ?? null;
        if (p && this.patientId === id) {
          this.selectedPatient = p;
          this.patientQuery = `${p.firstName} ${p.lastName}`;
        }
      },
      error: err => (this.error = this.errors.text(err, 'apptForm.error.loadPatients'))
    });
  }

  /* ---------- patient type-ahead (accessible combobox) ---------- */

  onQuery(text: string): void {
    this.patientQuery = text;
    if (this.patientId !== null) {
      this.patientId = null;
      this.selectedPatient = null;
      this.patientChanged();
    }
    this.seq++;
    clearTimeout(this.searchTimer);
    this.listOpen = false;
    this.results = [];
    this.activeIdx = -1;
    this.searchState = '';
    this.searchTimer = setTimeout(() => this.search(), AppointmentFormComponent.SEARCH_DEBOUNCE_MS);
  }

  private search(): void {
    const q = this.patientQuery.trim();
    const letters = q.replace(/[^\p{L}\p{N}]/gu, '');
    // text that looks like a health number never leaves the page
    if (!q || /[a-z]{4}\d/i.test(letters)) {
      return;
    }
    if (letters.length < 2) {
      this.searchState = 'min';
      return;
    }
    const seq = ++this.seq;
    this.patientService.list({ q, page: 0, size: AppointmentFormComponent.RESULTS }).subscribe({
      next: res => {
        if (seq !== this.seq) {
          return;
        }
        this.results = res.items;
        this.listOpen = res.items.length > 0;
        this.activeIdx = -1;
        this.searchState = res.items.length ? 'found' : 'none';
      },
      error: err => {
        if (seq === this.seq) {
          this.error = this.errors.text(err, 'apptForm.error.loadPatients');
        }
      }
    });
  }

  optionId(i: number): string {
    return `ap-opt-${this.results[i].id}`;
  }

  get activeDescendant(): string | null {
    return this.listOpen && this.activeIdx >= 0 ? this.optionId(this.activeIdx) : null;
  }

  onKey(e: KeyboardEvent): void {
    const n = this.results.length;
    switch (e.key) {
      case 'ArrowDown':
        if (n) {
          e.preventDefault();
          this.listOpen = true;
          this.activeIdx = (this.activeIdx + 1) % n;
        }
        break;
      case 'ArrowUp':
        if (n && this.listOpen) {
          e.preventDefault();
          this.activeIdx = this.activeIdx <= 0 ? n - 1 : this.activeIdx - 1;
        }
        break;
      case 'Enter':
        if (this.listOpen && this.activeIdx >= 0) {
          e.preventDefault(); // choosing must not submit the form
          this.choose(this.results[this.activeIdx]);
        }
        break;
      case 'Escape':
        if (this.listOpen) {
          e.preventDefault();
          this.listOpen = false;
          this.activeIdx = -1;
        }
        break;
    }
  }

  choose(p: PatientListItem): void {
    this.patientId = p.id;
    this.selectedPatient = p;
    this.patientQuery = `${p.firstName} ${p.lastName}`;
    this.listOpen = false;
    this.activeIdx = -1;
    this.searchState = '';
    this.patientChanged();
  }

  /** Only when creating, and only while the clinic does not know yet whether the patient accepts messages. */
  get askConsent(): boolean {
    return this.editId === null && this.selectedPatient?.contactConsent === 'UNKNOWN';
  }

  patientChanged(): void {
    this.consentChoice = 'UNKNOWN';
  }

  get fieldErrorList(): string[] {
    const labels: Record<string, TKey> = {
      scheduledAt: 'apptForm.field.scheduledAt', durationMinutes: 'apptForm.field.durationMinutes', location: 'appt.location',
      clinician: 'appt.clinician', type: 'appt.type', specialty: 'appt.specialty'
    };
    return Object.entries(this.fieldErrors).map(([k, v]) => {
      const text = this.errors.fieldText(k, v);
      return labels[k] ? this.i18n.t('common.withColon', { label: this.i18n.t(labels[k]) }) + ' ' + text : text;
    });
  }

  private fill(a: Appointment): void {
    this.loaded = true;
    this.patientId = a.patientId;
    this.fetchSelected(a.patientId);
    this.type = a.type;
    this.specialty = a.specialty ?? this.specialty;
    this.date = a.scheduledAt.substring(0, 10);
    this.time = a.scheduledAt.substring(11, 16);
    this.durationMinutes = a.durationMinutes;
    this.location = a.location ?? '';
    this.clinician = a.clinician ?? '';
  }

  submit(): void {
    this.error = null;
    this.fieldErrors = {};
    if (this.patientId === null) {
      this.error = this.i18n.t('apptForm.error.selectPatient');
      return;
    }
    this.saving = true;
    const body = {
      type: this.type,
      specialty: this.specialty,
      scheduledAt: `${this.date}T${this.time}:00`,
      durationMinutes: this.durationMinutes,
      location: this.location.trim() || null,
      clinician: this.clinician.trim() || null
    };
    if (this.editId !== null) {
      const id = this.editId;
      this.appointments.update(id, body).subscribe({
        next: () => {
          this.saving = false;
          this.router.navigate(['/appointments', id]);
        },
        error: err => this.fail(err)
      });
    } else {
      const patientId = this.patientId;
      const choice = this.askConsent && this.consentChoice !== 'UNKNOWN' ? this.consentChoice : null;
      // The consent goes first so the link message is not skipped for missing consent (spec 7.9). If the consent call
      // fails nothing is created; if it succeeds and the create then fails, the consent IS recorded: the patient is
      // updated locally (the fieldset disappears) and the form says so next to the create error.
      const create$ = choice
        ? this.desk.setConsent(patientId, choice).pipe(
            tap(() => this.consentRecorded(patientId, choice)),
            switchMap(() => this.appointments.create({ patientId, ...body })))
        : this.appointments.create({ patientId, ...body });
      create$.subscribe({
        next: res => {
          this.saving = false;
          this.created = res;
        },
        error: err => this.fail(err)
      });
    }
  }

  onLinkSent(patientId: number): void {
    this.notifications.notifySent(patientId);
  }

  /** Shown with a create error when the consent answer was already saved. */
  consentSaved = false;

  private consentRecorded(patientId: number, value: 'GRANTED' | 'WITHDRAWN'): void {
    this.consentSaved = true;
    if (this.selectedPatient?.id === patientId) {
      this.selectedPatient = { ...this.selectedPatient, contactConsent: value };
    }
  }

  private fail(err: unknown): void {
    this.saving = false;
    const api = apiErrorOf(err);
    if (api?.error === 'VALIDATION_FAILED') {
      this.fieldErrors = api.fieldErrors;
      this.error = Object.keys(api.fieldErrors).length ? null : this.i18n.t('error.code.VALIDATION_FAILED');
    } else {
      this.error = this.errors.text(err, 'apptForm.error.save', { NO_ACTIVE_QUESTIONNAIRE: 'error.msg.noQType', INVALID_STATE: 'apptForm.error.locked' });
    }
  }
}
