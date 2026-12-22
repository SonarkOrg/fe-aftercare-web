import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CanDirective } from '../auth/can.directive';
import { I18nModule } from '../i18n/i18n.module';
import { LanguageSwitchComponent } from '../i18n/language-switch/language-switch.component';
import { AvatarComponent } from './avatar/avatar.component';
import { IconComponent } from './icon/icon.component';
import { RoleBadgeComponent } from './role-badge/role-badge.component';
import { StatusChipComponent } from './status-chip/status-chip.component';

const CORE_DECLARED = [
  IconComponent, StatusChipComponent, AvatarComponent, CanDirective, RoleBadgeComponent, LanguageSwitchComponent
];

/**
 * What the eager app (shell, login, home) needs: icon, chips, avatar, role badge, language switch, `*appCan`.
 * AppModule imports only this one, so the heavier widgets of SharedModule stay out of the initial bundle (PRIV-A-47b:
 * the Angular 22 runtime is about 30 kB larger than 17's and the 650 kB budget holds). Kept in its own file because a
 * module file drags in every component it imports.
 */
@NgModule({
  declarations: CORE_DECLARED,
  imports: [CommonModule, FormsModule, RouterModule, I18nModule],
  exports: [...CORE_DECLARED, CommonModule, FormsModule, RouterModule, I18nModule]
})
export class CoreUiModule {}
