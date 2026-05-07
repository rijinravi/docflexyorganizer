import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router      = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  // On page refresh, MSAL may not have rehydrated yet but the user
  // still has a valid session stored. Attempt silent reinitialization
  // before blocking access.
  return authService.initializeAuth().then(() => {
    if (authService.isAuthenticated()) return true;
    return router.createUrlTree(['/login']);
  });
};
