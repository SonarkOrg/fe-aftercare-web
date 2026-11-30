import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { PatientsComponent } from './patients.component';

/**
 * The patient list: lazy-loaded (PRIV-A-03) so paging, search and the contact chips do not count toward the initial bundle.
 * Its add-patient drawer and flagged-duplicates view stay separately lazy standalone components.
 */
@NgModule({
  declarations: [PatientsComponent],
  imports: [
    SharedModule,
    RouterModule.forChild([{ path: '', component: PatientsComponent, data: { title: 'page.patients' } }])
  ]
})
export class PatientsModule {}
