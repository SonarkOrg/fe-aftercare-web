import { NgModule } from '@angular/core';
import { AlertTableComponent } from '../components/alert-table/alert-table.component';
import { FollowUpFormComponent } from '../components/follow-up-form/follow-up-form.component';
import { QuestionnaireFormComponent } from '../fhir/questionnaire-form/questionnaire-form.component';
import { AccessLinkComponent } from './access-link/access-link.component';
import { AppointmentBadgeComponent } from './appointment-badge/appointment-badge.component';
import { RingTileComponent } from './ring-tile/ring-tile.component';
import { TrendChartComponent } from './trend-chart/trend-chart.component';
import { CoreUiModule } from './core-ui.module';

const HEAVY_DECLARED = [
  RingTileComponent, TrendChartComponent, AppointmentBadgeComponent, AccessLinkComponent, AlertTableComponent,
  FollowUpFormComponent, QuestionnaireFormComponent
];

/** Charts, tables and forms: only the lazy pages use them (see CoreUiModule). */
@NgModule({
  declarations: HEAVY_DECLARED,
  imports: [CoreUiModule],
  exports: HEAVY_DECLARED
})
export class HeavyUiModule {}

/** Presentational building blocks shared by the lazy feature modules: everything of CoreUiModule and HeavyUiModule. */
@NgModule({
  exports: [CoreUiModule, HeavyUiModule]
})
export class SharedModule {}
