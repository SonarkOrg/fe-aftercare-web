import { Component, ChangeDetectionStrategy } from '@angular/core';
import { PageTitleService } from '../../shell/page-title.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-home',
    templateUrl: './home.component.html',
    standalone: false
})
export class HomeComponent {
  constructor(titles: PageTitleService) {
    titles.set('page.home');
  }
}
