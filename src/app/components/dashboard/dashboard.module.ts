import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { DashboardComponent } from './dashboard.component';

/** The dashboard: lazy-loaded so the initial bundle stays under budget (PRIV-A-47b: Angular 22 runtime is about 30 kB larger). */
@NgModule({
  declarations: [DashboardComponent],
  imports: [SharedModule, RouterModule.forChild([{ path: '', component: DashboardComponent, data: { title: 'page.dashboard' } }])]
})
export class DashboardPageModule {}
