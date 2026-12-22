import { Component, ChangeDetectionStrategy } from '@angular/core';
import { StaffAuth } from '../../auth/staff-auth';
import { PageTitleService } from '../../shell/page-title.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-login',
    templateUrl: './login.component.html',
    standalone: false
})
export class LoginComponent {

  constructor(public auth: StaffAuth, titles: PageTitleService) {
    titles.set('page.login');
  }

  login() {
    this.auth.login('/dashboard');
  }

  logout() {
    this.auth.logout();
  }
}
