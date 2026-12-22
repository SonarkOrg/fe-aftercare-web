import { Component, ChangeDetectionStrategy } from '@angular/core';
import { StaffAuth } from './auth/staff-auth';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrl: './app.component.css',
    standalone: false
})
export class AppComponent {
  title = 'fe-aftercare-web';

  // Instantiate StaffAuth at startup so (in Auth0 mode) it handles the ?code=&state= callback before the '' -> /home redirect drops the query.
  constructor(_auth: StaffAuth) { }
}
