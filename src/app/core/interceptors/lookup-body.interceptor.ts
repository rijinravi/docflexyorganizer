import { HttpInterceptorFn } from '@angular/common/http';
import { API_CONFIG } from '../config/api.config';

/**
 * Automatically injects `tenantId` and `userEmail` into the JSON body of
 * every POST, PUT, and DELETE request sent to the backend API.
 *
 * These values are read from `CurrentUser` stored in localStorage after
 * a successful Azure AD login — no need to pass them in individual methods.
 *
 * Only applies to requests targeting our configured API host.
 */
export const lookupBodyInterceptor: HttpInterceptorFn = (req, next) => {
  const isMutating = ['POST', 'PUT', 'DELETE'].includes(req.method);
  const isBackend = req.url.startsWith(API_CONFIG.userProfileApiHost);

  if (!isMutating || !isBackend) {
    return next(req);
  }

  // Read the logged-in user from localStorage (set by AuthService after login)
  let tenantId = '';
  let userEmail = '';
  let enterprise = '';

  try {
    const raw = localStorage.getItem('CurrentUser');
    if (raw) {
      const user = JSON.parse(raw);
      tenantId = user?.tenantId ?? '';
      userEmail = user?.mail ?? user?.userPrincipalName ?? '';
      enterprise = user?.selectedEnterprise ?? null
    }
  } catch {
    // If parsing fails, proceed with empty values rather than blocking the request
  }

  // Merge into the existing body (only when body is a plain JSON object)
  let updatedBody = req.body;
  if (req.body && typeof req.body === 'object' && !(req.body instanceof FormData)) {
    updatedBody = { ...req.body, tenantId, userEmail, enterprise };
  } else if (!req.body) {
    // Body-less POST/PUT/DELETE — create a minimal body
    updatedBody = { tenantId, userEmail, enterprise };
  }

  return next(req.clone({ body: updatedBody }));
};
