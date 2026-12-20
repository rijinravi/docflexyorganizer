import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

function isSpecialUser(auth: AuthService): boolean {
  const user = auth.getCurrentUser() as any;
  const flag = user?.isSpecialUser ?? user?.IsSpecialUser;
  return flag === true || flag === 1 ||
    (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
}

export const specialUserGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return isSpecialUser(auth) ? true : router.createUrlTree(['/dashboard']);
};

export const standardUserGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return isSpecialUser(auth) ? router.createUrlTree(['/admin']) : true;
};
