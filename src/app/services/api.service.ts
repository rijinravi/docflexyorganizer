import { Injectable } from '@angular/core';
import {
  HttpClient, HttpHeaders, HttpErrorResponse,
  HttpBackend, HttpParams
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { GlobalService } from './global.service';
import { environment } from '../../environments/environment';

const jsonHeaders = () =>
  new HttpHeaders({ 'Content-Type': 'application/json', micro: 'false' });

const defaultOptions = () => ({
  headers: jsonHeaders(),
  observe: 'response' as const
});

@Injectable({ providedIn: 'root' })
export class ApiService {
  private baseUrl: string;

  /** HTTP client that bypasses interceptors (e.g. for public endpoints) */
  readonly bypassedClient: HttpClient;

  constructor(
    private http: HttpClient,
    private globalService: GlobalService,
    private httpBackend: HttpBackend,
    private router: Router
  ) {
    this.baseUrl = (this.globalService.microServiceUrl() || '').replace(/\/+$/, '');
    this.bypassedClient = new HttpClient(httpBackend);
  }

  // ── Shared API ─────────────────────────────────────────────────────────
  // TenantId & UserEmail are injected automatically by lookupBodyInterceptor.

  postShared<T>(path: string, body: any = {}): Observable<T> {
    return this.http
      .post<T>(`${this.baseUrl}/${path}`, body, defaultOptions())
      .pipe(map(r => (r as any).body ?? r as any), catchError(this.handleError));
  }

  getShared<T>(path: string): Observable<T> {
    return this.http
      .get<T>(`${this.baseUrl}/${path}`, defaultOptions())
      .pipe(map(r => (r as any).body ?? r as any), catchError(this.handleError));
  }

  deleteShared<T>(path: string, body: any = {}): Observable<T> {
    return this.http
      .delete<T>(`${this.baseUrl}/${path}`, { headers: jsonHeaders(), observe: 'response', body })
      .pipe(map(r => (r as any).body ?? r as any), catchError(this.handleError));
  }

  // ── Generic CRUD ───────────────────────────────────────────────────────

  private buildUrl(url: string, id?: any): string {
    const base = (this.baseUrl || '').replace(/\/+$/, '');
    const cleanUrl = url.startsWith('/') ? url : `/${url}`;
    return id !== undefined ? `${base}${cleanUrl}/${id}` : `${base}${cleanUrl}`;
  }

  getAll<T>(url: string): Observable<any> {
    return this.http
      .get<T>(this.buildUrl(url), defaultOptions())
      .pipe(tap(r => r), catchError(this.handleError));
  }

  get<T>(url: string, id?: any): Observable<any> {
    return this.http
      .get<T>(this.buildUrl(url, id), defaultOptions())
      .pipe(tap(r => r), catchError(this.handleError));
  }

  post<T>(url: string, body: any): Observable<any> {
    return this.http
      .post<T>(this.buildUrl(url), body, defaultOptions())
      .pipe(tap(r => r), catchError(this.handleError));
  }

  put<T>(url: string, body: any): Observable<any> {
    return this.http
      .put<T>(this.buildUrl(url), body, defaultOptions())
      .pipe(tap(r => r), catchError(this.handleError));
  }

  delete<T>(url: string, id: any): Observable<any> {
    return this.http
      .delete<T>(this.buildUrl(url, id), defaultOptions())
      .pipe(tap(r => r), catchError(this.handleError));
  }

  // ── File operations ────────────────────────────────────────────────────

  getFile(url: string): Observable<ArrayBuffer> {
    return this.http
      .get(this.baseUrl + url, { responseType: 'arraybuffer' })
      .pipe(catchError(this.handleError));
  }

  postFile(url: string, body: any = ''): Observable<ArrayBuffer> {
    return this.http
      .post(this.baseUrl + url, body, {
        responseType: 'arraybuffer',
        headers: new HttpHeaders({ micro: 'false' })
      })
      .pipe(catchError(this.handleError));
  }

  getBlob(url: string): Observable<Blob> {
    return this.http
      .get(this.baseUrl + url, {
        headers: new HttpHeaders({ Accept: 'text/plain', micro: 'false' }),
        responseType: 'blob'
      })
      .pipe(catchError(this.handleError));
  }

  postCsv(url: string, body: any): Observable<Blob> {
    return this.http
      .post(url, body, {
        headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
        responseType: 'blob'
      })
      .pipe(catchError(this.handleError));
  }

  // ── Xml ────────────────────────────────────────────────────────────────

  getXml(url: string): Observable<string> {
    return this.http
      .get(this.baseUrl + url, {
        headers: new HttpHeaders({ 'Content-Type': 'application/xml', micro: 'false' }),
        responseType: 'text'
      })
      .pipe(catchError(this.handleError));
  }

  // ── Navigation helpers ─────────────────────────────────────────────────

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  // ── Error handler ──────────────────────────────────────────────────────

  private handleError(error: HttpErrorResponse): Observable<never> {
    if (error.error instanceof ErrorEvent) {
      console.error('Client error:', error.error.message);
    } else {
      console.error(`HTTP ${error.status}:`, error.error);
    }
    return throwError(() => error);
  }
}
