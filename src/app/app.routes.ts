import { Routes } from '@angular/router';
import { LoginComponent } from './features/auth/pages/login/login.component';
import { ShellComponent } from './layout/shell/shell.component';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },

  // Public route
  { path: 'login', component: LoginComponent },

  // Protected routes — wrapped in shell layout
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'appointments',
        loadComponent: () =>
          import('./features/appointments/pages/scheduler/scheduler.component')
            .then(m => m.SchedulerComponent)
      },
      {
        path: 'account-info',
        loadComponent: () =>
          import('./features/account/pages/account-info/account-info.component')
            .then(m => m.AccountInfoComponent)
      },
    ]
  },

  { path: '**', redirectTo: 'login' }
];
