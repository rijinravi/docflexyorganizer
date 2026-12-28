import { Routes } from '@angular/router';
import { LoginComponent } from './features/auth/pages/login/login.component';
import { ShellComponent } from './layout/shell/shell.component';
import { authGuard } from './core/guards/auth.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { teamOwnerGuard } from './core/guards/team-owner.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

  // Public route
  { path: 'login', component: LoginComponent },
  { path: 'subscribe', loadComponent: () => import('./features/subscription/subscribe.component').then(m => m.SubscribeComponent) },
  { path: 'activate-account', loadComponent: () => import('./features/subscription/activate-account.component').then(m => m.ActivateAccountComponent) },
  { path: 'help-support', loadComponent: () => import('./features/support/help-support.component').then(m => m.HelpSupportComponent) },

  // Protected routes — wrapped in shell layout
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'enterprise-selection',
        loadComponent: () =>
          import('./features/auth/pages/enterprise-selection/enterprise-selection.component')
            .then(m => m.EnterpriseSelectionComponent)
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/pages/dashboard/dashboard.component')
            .then(m => m.DashboardComponent)
      },
      {
        path: 'dashboard/:departmentId',
        loadComponent: () =>
          import('./features/dashboard/pages/dashboard/dashboard.component')
            .then(m => m.DashboardComponent)
      },
      {
        path: 'dashboard/:departmentId/file/:fileId',
        loadComponent: () =>
          import('./features/dashboard/pages/file-viewer/file-viewer.component')
            .then(m => m.FileViewerComponent)
      },
      { path: 'manage-team', canActivate: [teamOwnerGuard], loadComponent: () => import('./features/team/manage-team.component').then(m => m.ManageTeamComponent) },
      { path: 'audit-log', loadComponent: () => import('./features/audit/audit-log.component').then(m => m.AuditLogComponent) },
      { path: 'my-subscription', loadComponent: () => import('./features/subscription/my-subscription.component').then(m => m.MySubscriptionComponent) },
      { path: 'change-password', loadComponent: () => import('./features/user/pages/change-password/change-password.component').then(m => m.ChangePasswordComponent) },
      { path: 'subscription-admin', loadComponent: () => import('./features/subscription/subscription-admin.component').then(m => m.SubscriptionAdminComponent) },
      { path: 'department-management', loadComponent: () => import('./features/admin/customer-department-management.component').then(m => m.CustomerDepartmentManagementComponent) },
      { path: 'product-subscriptions', loadComponent: () => import('./features/subscription/product-subscriptions.component').then(m => m.ProductSubscriptionsComponent) },
      {
        path: 'admin',
        loadComponent: () =>
          import('./features/admin/admin.component').then(m => m.AdminComponent)
      },
      {
        path: 'search-analytics',
        loadComponent: () =>
          import('./features/analytics/search-analytics.component').then(m => m.SearchAnalyticsComponent)
      },
      {
          path: 'live-meeting',
       loadComponent: () =>
    import('./features/live-meeting/pages/live-meeting/live-meeting.component')
      .then(m => m.LiveMeetingComponent)
}
    ]
  },

  { path: '**', redirectTo: 'dashboard' }
];
