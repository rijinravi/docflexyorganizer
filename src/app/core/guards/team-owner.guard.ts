import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SubscriptionService } from '../../services/subscription.service';
import { AuthService } from '../../services/auth.service';

export const teamOwnerGuard: CanActivateFn = () => {
  const router = inject(Router);
  const subscriptions = inject(SubscriptionService);
  const auth = inject(AuthService);
  const user: any = auth.getCurrentUser();
  const enterpriseId = Number(localStorage.getItem('SelectedEnterpriseId') || user?.selectedEnterpriseId || 0);

  if (!enterpriseId) return router.parseUrl('/dashboard');

  return subscriptions.getTeam(enterpriseId).pipe(
    map(() => true),
    catchError(() => of(router.parseUrl('/dashboard')))
  );
};
