import { APP_INITIALIZER, NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { CoreUiModule } from './shared/core-ui.module';
import { I18nService } from './i18n/i18n.service';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { LoginComponent } from './shared/login/login.component';
import { staffAuthProviders } from './auth/staff-auth.providers';
import { ForbiddenInterceptor } from './auth/forbidden.interceptor';
import { StaffAuthInterceptor } from './auth/staff-auth.interceptor';
import { ShellComponent } from './shell/shell.component';
import { FooterComponent } from './shared/footer/footer.component';
import { HomeComponent } from './components/home/home.component';

@NgModule({ declarations: [
        AppComponent,
        LoginComponent,
        ShellComponent,
        FooterComponent,
        HomeComponent
    ],
    bootstrap: [AppComponent], imports: [BrowserModule,
        AppRoutingModule,
        FormsModule,
        CoreUiModule], providers: [
        { provide: APP_INITIALIZER, multi: true, useFactory: (i: I18nService) => () => i.boot(), deps: [I18nService] },
        ...staffAuthProviders,
        { provide: HTTP_INTERCEPTORS, useClass: StaffAuthInterceptor, multi: true },
        { provide: HTTP_INTERCEPTORS, useClass: ForbiddenInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi())
    ] })
export class AppModule { }
