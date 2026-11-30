import { ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AccessLinkComponent } from '../shared/access-link/access-link.component';

/** The kind/targetId every rendered <app-access-link> was given (A-44: a copy is reported against that target). */
export function accessLinkInputs(fixture: ComponentFixture<unknown>): { kind: string | null; targetId: number | null }[] {
  return fixture.debugElement.queryAll(By.directive(AccessLinkComponent))
    .map(d => ({ kind: (d.componentInstance as AccessLinkComponent).kind, targetId: (d.componentInstance as AccessLinkComponent).targetId }));
}
