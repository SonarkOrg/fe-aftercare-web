import { Component, ElementRef, HostListener, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { RestrictionService } from '../../../Services/Restriction.service';
import { StaffService } from '../../../Services/Staff.service';
import { ApiErrorsService } from '../../../i18n/api-errors';
import { I18nService } from '../../../i18n/i18n.service';
import { TKey } from '../../../i18n/i18n.types';
import { apiErrorOf } from '../../../models/api-error.model';
import { AccessRole } from '../../../models/me.model';
import {
  AccessRestriction, AccessRestrictionRequest, RESTRICTED_SECTIONS, RESTRICTION_ROLES, RestrictedSection, RestrictionRole, RestrictionTargetKind
} from '../../../models/restriction.model';
import { Staff } from '../../../models/staff.model';
import { businessToday } from '../../../shared/link.util';
import { looksLikeNam } from '../../../shared/ramq.util';
import { ChipSpec, GLYPH } from '../../../shared/status';

/** The label key of each section (literal keys so the i18n checker sees them). */
export const SECTION_KEY: Record<RestrictedSection, TKey> = {
  ALL: 'restrict.section.ALL',
  DEMOGRAPHICS: 'restrict.section.DEMOGRAPHICS',
  MEDICAL: 'restrict.section.MEDICAL',
  TIMELINE_NOTES: 'restrict.section.TIMELINE_NOTES',
  DOCUMENTS: 'restrict.section.DOCUMENTS',
  MESSAGES: 'restrict.section.MESSAGES',
  FOLLOW_UPS_CHECKINS_ALERTS: 'restrict.section.FOLLOW_UPS_CHECKINS_ALERTS',
  APPOINTMENTS: 'restrict.section.APPOINTMENTS'
};

const ROLE_KEY: Record<AccessRole, TKey> = {
  ADMIN: 'enum.accessRole.ADMIN', PHYSICIAN: 'enum.accessRole.PHYSICIAN', NURSE: 'enum.accessRole.NURSE', RECEPTION: 'enum.accessRole.RECEPTION'
};

/** Sections that stop the desk from recording an arrival (the patient row and the appointment). */
const DESK_SECTIONS: RestrictedSection[] = ['ALL', 'DEMOGRAPHICS', 'APPOINTMENTS'];

type FormField = 'target' | 'sections' | 'noticeReceivedOn' | 'noticeReference';

/** « Restrictions d'accès » of one patient (PRIV-A-07, RESTRICTION_MANAGE): LRSSS art. 7 restrictions in force and removed ones. */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-patient-restrictions',
    templateUrl: './patient-restrictions.component.html',
    // the French button label and the section list are longer than the title leaves room for at 390 px: wrap, never cut
    styles: ['.rest-head { flex-wrap: wrap; row-gap: 8px; } .rest-row { flex-wrap: wrap; } .rest-row .row__sub, .rest-row .row__name { white-space: normal; overflow-wrap: anywhere; } .rest-row .row__main { min-width: 0; flex: 1 1 220px; } .rest-sections { border: 0; padding: 0; margin: 0 0 16px; min-width: 0; } .rest-sections legend { padding: 0; margin-bottom: 4px; } .rest-check { display: flex; align-items: center; gap: 10px; min-height: 44px; } .rest-check input { flex: none; }'],
    standalone: false
})
export class PatientRestrictionsComponent implements OnInit, OnDestroy {
  @Input() patientId = 0;

  readonly allSections = RESTRICTED_SECTIONS;
  readonly roles = RESTRICTION_ROLES;
  readonly sectionKey = SECTION_KEY;

  rows: AccessRestriction[] = [];
  loading = true;
  loadError = false;
  notice: string | null = null;
  actionError: string | null = null;

  drawer = false;
  saving = false;
  today = businessToday();
  staff: Staff[] = [];
  form = this.emptyForm();
  errors: Partial<Record<FormField, string>> = {};
  banner: string | null = null;

  @ViewChild('drawerEl') drawerEl?: ElementRef<HTMLElement>;
  private trigger: HTMLElement | null = null;

  constructor(private service: RestrictionService, private staffService: StaffService, private apiErrors: ApiErrorsService, public i18n: I18nService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    document.body.classList.remove('drawer-open');
  }

  private emptyForm() {
    return {
      targetKind: 'STAFF' as RestrictionTargetKind, staffId: '' as number | '', role: '' as RestrictionRole | '',
      sections: new Set<RestrictedSection>(['ALL']), noticeReceivedOn: businessToday(), noticeReference: '', explained: false
    };
  }

  load(): void {
    this.loading = true;
    this.loadError = false;
    this.service.list(this.patientId).subscribe({
      next: r => {
        this.rows = r;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.loadError = true;
      }
    });
  }

  get active(): AccessRestriction[] {
    return this.rows.filter(r => !r.revokedAt);
  }

  chip(r: AccessRestriction): ChipSpec {
    return r.revokedAt
      ? { tone: 'neutral', glyph: GLYPH.neutral, label: { key: 'restrict.chip.revoked' } }
      : { tone: 'info', glyph: GLYPH.info, label: { key: 'restrict.chip.active' } };
  }

  targetName(r: AccessRestriction): string {
    return r.targetKind === 'STAFF' ? (r.targetStaffName ?? `#${r.targetStaffId}`) : this.i18n.t(ROLE_KEY[r.targetRole ?? 'RECEPTION']);
  }

  sectionsText(list: RestrictedSection[]): string {
    return list.map(s => this.i18n.t(SECTION_KEY[s])).join(', ');
  }

  roleLabel(r: AccessRole): string {
    return this.i18n.t(ROLE_KEY[r]);
  }

  when(iso: string): string {
    return iso.substring(0, 10);
  }

  /* ---------- the form ---------- */

  get selectedStaff(): Staff | null {
    return this.form.staffId === '' ? null : this.staff.find(s => s.id === this.form.staffId) ?? null;
  }

  /** The desk records arrivals: a restriction on reception (as a category or one reception member) over identity or appointments stops that. */
  get receptionWarning(): boolean {
    const f = this.form;
    const reception = f.targetKind === 'ROLE' ? f.role === 'RECEPTION' : this.selectedStaff?.accessRole === 'RECEPTION';
    return reception && DESK_SECTIONS.some(s => f.sections.has(s));
  }

  get canSubmit(): boolean {
    return this.form.explained && !this.saving;
  }

  isChecked(s: RestrictedSection): boolean {
    return this.form.sections.has(s);
  }

  /** « Whole file » replaces every other choice; unchecking it leaves nothing checked (the form then asks for a part). */
  toggleSection(s: RestrictedSection, on: boolean): void {
    const set = this.form.sections;
    if (s === 'ALL') {
      set.clear();
      if (on) {
        set.add('ALL');
      }
      return;
    }
    if (on) {
      set.add(s);
    } else {
      set.delete(s);
    }
  }

  setTargetKind(k: RestrictionTargetKind): void {
    this.form.targetKind = k;
    this.errors.target = undefined;
  }

  openAdd(trigger: HTMLElement | null): void {
    this.form = this.emptyForm();
    this.today = businessToday();
    this.errors = {};
    this.banner = null;
    this.trigger = trigger ?? (document.activeElement as HTMLElement | null);
    this.drawer = true;
    document.body.classList.add('drawer-open');
    if (!this.staff.length) {
      this.staffService.list().subscribe({
        next: l => (this.staff = l.filter(s => s.active)),
        error: () => { /* the category choice still works */ }
      });
    }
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

  private body(): AccessRestrictionRequest {
    const f = this.form;
    const ref = f.noticeReference.trim();
    const req: AccessRestrictionRequest = {
      targetKind: f.targetKind,
      sections: f.sections.has('ALL') ? ['ALL'] : this.allSections.filter(s => f.sections.has(s)),
      noticeReceivedOn: f.noticeReceivedOn,
      consequencesExplained: true
    };
    if (f.targetKind === 'STAFF') {
      req.targetStaffId = f.staffId as number;
    } else {
      req.targetRole = f.role as RestrictionRole;
    }
    if (ref) {
      req.noticeReference = ref;
    }
    return req;
  }

  save(): void {
    if (this.saving || !this.form.explained) {
      return;
    }
    const f = this.form;
    this.errors = {};
    this.banner = null;
    const required = this.i18n.t('error.field.required');
    if (f.targetKind === 'STAFF' ? f.staffId === '' : f.role === '') {
      this.errors.target = required;
    }
    if (f.sections.size === 0) {
      this.errors.sections = required;
    }
    if (!f.noticeReceivedOn) {
      this.errors.noticeReceivedOn = required;
    }
    if (looksLikeNam(f.noticeReference)) {
      this.errors.noticeReference = this.i18n.t('error.field.looksLikeHealthNumber');
    }
    if (Object.keys(this.errors).length) {
      return;
    }
    this.saving = true;
    this.service.create(this.patientId, this.body()).subscribe({
      next: () => {
        this.saving = false;
        this.closeDrawer();
        this.load();
      },
      error: err => {
        this.saving = false;
        const fields = apiErrorOf(err)?.fieldErrors ?? {};
        if (Object.keys(fields).length) {
          const texts = this.apiErrors.fieldTexts(err);
          const unknown: string[] = [];
          for (const [field, text] of Object.entries(texts)) {
            if (field === 'noticeReceivedOn' || field === 'noticeReference' || field === 'sections') {
              this.errors[field] = text;
            } else if (field === 'targetStaffId' || field === 'targetRole' || field === 'targetKind') {
              this.errors.target = text;
            } else {
              unknown.push(text);
            }
          }
          this.banner = unknown.length ? unknown.join(' ') : null;
        } else {
          this.banner = this.apiErrors.text(err, 'restrict.error.save');
        }
      }
    });
  }

  revoke(r: AccessRestriction): void {
    if (!window.confirm(this.i18n.t('restrict.revokeConfirm'))) {
      return;
    }
    this.actionError = null;
    this.service.revoke(this.patientId, r.id).subscribe({
      next: () => this.load(),
      error: err => (this.actionError = this.apiErrors.text(err, 'restrict.error.revoke'))
    });
  }
}
