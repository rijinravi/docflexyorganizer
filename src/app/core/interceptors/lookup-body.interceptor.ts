import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * Automatically injects `tenantId` and `userEmail` into the JSON body of
 * every POST, PUT, and DELETE request sent to the backend API.
 *
 * These values are read from `CurrentUser` stored in localStorage after
 * a successful login — no need to pass them in individual methods.
 *
 * Only applies to requests targeting our configured API host.
 */
export const lookupBodyInterceptor: HttpInterceptorFn = (req, next) => {
  const isMutating = ['POST', 'PUT', 'DELETE'].includes(req.method);
  const host = (environment.apiBaseUrl || '').replace(/\/+$/, '');
  const isBackend = !!host && req.url.startsWith(host);

  if (!isMutating || !isBackend || req.url.includes('/Loginaccount/Authenticate')) {
    return next(req);
  }

  // Read the logged-in user from localStorage (set by AuthService after login)
  let tenantId = '';
  let userEmail = '';
  let enterprise = '';
  // let enterpriseId = ''; // uncomment along with the lines below to include enterpriseId in every request

  try {
    const raw = localStorage.getItem('CurrentUser');
    if (raw) {
      const user = JSON.parse(raw);
      tenantId = user?.tenantId ?? '';
      userEmail = user?.mail ?? user?.userPrincipalName ?? '';
      enterprise = user?.selectedEnterpriseId ?? null;
      // enterpriseId = user?.selectedEnterpriseId ?? '';
    }
  } catch {
    // If parsing fails, proceed with empty values rather than blocking the request
  }

  // Merge into the existing body (only when body is a plain JSON object)
  let updatedBody = req.body;
  if (req.body && typeof req.body === 'object' && !(req.body instanceof FormData)) {
    const body = req.body as Record<string, unknown>;
    updatedBody = { ...body, tenantId, userEmail, enterprise: body['enterprise'] ?? enterprise };
  } else if (!req.body) {
    updatedBody = { tenantId, userEmail, enterprise };
  }

  return next(req.clone({ body: updatedBody }));
};
