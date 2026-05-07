import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Attaches the Azure access token to requests targeting Microsoft Graph API.
 * Extend the URL check to include your own backend base URL as needed.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('azure_access_token');

  if (token && req.url.includes('graph.microsoft.com')) {
    const authReq = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
    return next(authReq);
  }

  return next(req);
};
