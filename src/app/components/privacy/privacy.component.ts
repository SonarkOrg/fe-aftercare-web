import { Component, ElementRef, QueryList, ViewChildren, ChangeDetectionStrategy } from '@angular/core';

export type PrivacyTab = 'log' | 'register';
const TABS: PrivacyTab[] = ['log', 'register'];

/**
 * The Privacy page (PRIV-A-23), AUDIT_READ: the clinic-wide access log lives here (Settings only links to it), next to the art. 265
 * communications register (PRIV-A-25). A-24 / A-27 add their tabs after these. A tab's content is created on first open and kept (hidden).
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-privacy',
    templateUrl: './privacy.component.html',
    standalone: false
})
export class PrivacyComponent {
  readonly tabs = TABS;
  tab: PrivacyTab = 'log';
  /** Tabs opened at least once. */
  visited = new Set<PrivacyTab>(['log']);

  @ViewChildren('tabBtn') tabButtons?: QueryList<ElementRef<HTMLButtonElement>>;

  select(t: PrivacyTab, focus = false): void {
    this.tab = t;
    this.visited.add(t);
    if (focus) {
      setTimeout(() => this.tabButtons?.get(TABS.indexOf(t))?.nativeElement.focus());
    }
  }

  onTabKey(e: KeyboardEvent): void {
    const i = TABS.indexOf(this.tab);
    let next = -1;
    switch (e.key) {
      case 'ArrowRight': next = (i + 1) % TABS.length; break;
      case 'ArrowLeft': next = (i + TABS.length - 1) % TABS.length; break;
      case 'Home': next = 0; break;
      case 'End': next = TABS.length - 1; break;
    }
    if (next >= 0) {
      e.preventDefault();
      this.select(TABS[next], true);
    }
  }
}
