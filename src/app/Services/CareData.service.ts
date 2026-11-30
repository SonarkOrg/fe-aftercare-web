import { Injectable } from '@angular/core';
import { Observable, catchError, expand, forkJoin, map, of, reduce, switchMap, EMPTY } from 'rxjs';
import { Permissions } from '../auth/permissions.service';
import { Alert } from '../models/alert.model';
import { Appointment } from '../models/appointment.model';
import { CheckIn } from '../models/follow-up.model';
import { PageResponse, PatientListItem, PatientListQuery } from '../models/patient.model';
import { RuleJson } from '../models/questionnaire-definition.model';
import { CareFeeds, CareSnapshot, PatientRow } from '../shared/care.model';
import { addDays, businessNow, businessToday } from '../shared/link.util';
import { buildRows } from '../shared/patient-status';
import { AlertService } from './Alert.service';
import { AppointmentService } from './Appointment.service';
import { CheckInFeedService } from './CheckInFeed.service';
import { PatientService } from './Patient.service';
import { QuestionnaireDefinitionService } from './QuestionnaireDefinition.service';

/** The server refuses a page or an id list over 100 (PRIV-A-03). */
const MAX = 100;

export interface PageRows {
  rows: PatientRow[];
  page: number;
  hasMore: boolean;
}

/**
 * Shared by the Dashboard and Patients pages. The patient directory is never fetched whole (PRIV-A-03): the Dashboard asks
 * for the patients its feeds name plus every patient with an active follow-up, the Patients page asks one page at a time.
 * Limits: "last check-in" only looks back 31 days (older shows "—", which only affects INACTIVE patients because
 * follow-ups last at most 30 days) and "next appointment" only looks ahead 31 days.
 */
@Injectable({ providedIn: 'root' })
export class CareDataService {
  constructor(
    private patients: PatientService,
    private alerts: AlertService,
    private checkIns: CheckInFeedService,
    private appointments: AppointmentService,
    private definitions: QuestionnaireDefinitionService,
    private permissions: Permissions
  ) {}

  /** Clinical feeds only with CLINICAL_READ, the schedule only with APPOINTMENT_READ. */
  feeds(): Observable<CareFeeds> {
    const today = businessToday();
    const clinical = this.permissions.can('CLINICAL_READ');
    return forkJoin({
      alerts: clinical ? this.alerts.list() : of<Alert[]>([]),
      checkIns: clinical ? this.checkIns.range(addDays(today, -30), today) : of<CheckIn[]>([]),
      appointments: this.permissions.can('APPOINTMENT_READ') ? this.appointments.list(today, addDays(today, 30)) : of<Appointment[]>([])
    }).pipe(map(f => ({ today, ...f })));
  }

  /** First load of the Patients page: the feeds and the first page of patients in parallel. */
  loadPage(query: PatientListQuery): Observable<PageRows & { feeds: CareFeeds }> {
    return forkJoin({ feeds: this.feeds(), res: this.patients.list(query) }).pipe(
      switchMap(({ feeds, res }) => this.rowsFor(res.items, feeds).pipe(
        map(rows => ({ feeds, rows, page: res.page, hasMore: res.hasMore })))));
  }

  /** One page of the directory joined to already-fetched feeds. */
  pageRows(feeds: CareFeeds, query: PatientListQuery): Observable<PageRows> {
    return this.patients.list(query).pipe(
      switchMap(res => this.rowsFor(res.items, feeds).pipe(map(rows => ({ rows, page: res.page, hasMore: res.hasMore }))))
    );
  }

  loadDashboard(): Observable<CareSnapshot> {
    const clinical = this.permissions.can('CLINICAL_READ');
    return this.feeds().pipe(switchMap(feeds => {
      const named = Array.from(new Set([...feeds.alerts, ...feeds.checkIns, ...feeds.appointments].map(x => x.patientId).filter((id): id is number => id !== undefined)));
      const chunks: number[][] = [];
      for (let i = 0; i < named.length; i += MAX) {
        chunks.push(named.slice(i, i + MAX));
      }
      const byIds$ = chunks.length ? forkJoin(chunks.map(ids => this.patients.list({ ids, size: MAX }))) : of<PageResponse<PatientListItem>[]>([]);
      // A patient with an active follow-up who sent nothing is in no feed, yet is exactly the one the missed-check-in count needs.
      const active$ = clinical ? this.allActive() : of<PatientListItem[]>([]);
      return forkJoin({ byIds: byIds$, active: active$ }).pipe(
        switchMap(({ byIds, active }) => {
          const seen = new Map<number, PatientListItem>();
          [...byIds.flatMap(r => r.items), ...active].forEach(p => seen.set(p.id, p));
          return this.rowsFor([...seen.values()], feeds);
        }),
        map(rows => ({ today: feeds.today, rows, alerts: feeds.alerts, checkIns: feeds.checkIns, appointments: feeds.appointments }))
      );
    }));
  }

  private allActive(): Observable<PatientListItem[]> {
    return this.patients.list({ activeFollowUp: true, page: 0, size: MAX }).pipe(
      expand(res => (res.hasMore ? this.patients.list({ activeFollowUp: true, page: res.page + 1, size: MAX }) : EMPTY)),
      reduce<PageResponse<PatientListItem>, PatientListItem[]>((all, res) => all.concat(res.items), [])
    );
  }

  private rowsFor(patients: PatientListItem[], feeds: CareFeeds): Observable<PatientRow[]> {
    const ids = Array.from(new Set(
      patients.map(p => p.activeFollowUp?.questionnaireDefinitionId).filter((id): id is number => id !== undefined)));
    // A definition that fails to load only costs that follow-up its thresholds; it never fails the snapshot.
    const defs$ = ids.length
      ? forkJoin(ids.map(id => this.definitions.get(id).pipe(catchError(() => of(null)))))
      : of([]);
    return defs$.pipe(map(defs => {
      const rules = new Map<number, RuleJson[]>();
      defs.forEach(d => d && rules.set(d.id, d.rules));
      return buildRows({ patients, ...feeds, rules, nowLocal: businessNow() });
    }));
  }
}
