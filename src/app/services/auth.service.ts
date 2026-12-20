import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap, catchError, throwError } from 'rxjs';
import { User } from '../core/models/user.model';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  private accessToken: string | null = null;
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  /** Emits the newly-selected enterprise name whenever the user switches enterprise. */
  private enterpriseChangedSubject = new BehaviorSubject<string | null>(null);
  public enterpriseChanged$ = this.enterpriseChangedSubject.asObservable();

  constructor() {
    this.loadUserFromStorage();
  }

  private loadUserFromStorage() {
    const user = this.getCurrentUser();
    const token = user ? (user.token || user.accessToken || (user as any)?.Token || (user as any)?.token) : null;
    if (user && token) {
      this.accessToken = token;
      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(true);
    }
  }

  // Initialize Auth rehydrates user state from localStorage
  async initializeAuth(): Promise<void> {
    this.loadUserFromStorage();
  }

  login(credentials: any): Observable<any> {
    const baseUrl = (environment.apiBaseUrl || '').replace(/\/+$/, '');
    const loginApi = `${baseUrl}/Loginaccount/Authenticate`;
    const payload = {
      loginAccountID: 0,
      username: credentials.username,
      password: credentials.password,
      emailAddress: '', // placeholder as required by the API
      isActive: true,
      createdDate: new Date().toISOString()
    };

    return this.http.post<any>(loginApi, payload).pipe(
      tap(response => {
        const token = response?.token || response?.Token || response?.accessToken || response?.data?.token;
        if (response && token) {
          this.accessToken = token;
          const user: User = {
            userid: response.userid ?? response.userId ?? response.loginAccountID,
            username: response.username ?? response.userName,
            isSpecialUser: this.toBooleanFlag(response.isSpecialUser ?? response.IsSpecialUser),
            isSuperAdmin: this.toBooleanFlag(response.isSuperAdmin ?? response.IsSuperAdmin),
            token: token,
            accessToken: token,
            expiration: response.expiration
          };
          this.currentUserSubject.next(user);
          this.isAuthenticatedSubject.next(true);
          try {
            localStorage.setItem('CurrentUser', JSON.stringify(user));
          } catch (e) {
            console.error('[AuthService] Error storing CurrentUser:', e);
          }
        }
      }),
      catchError(err => throwError(() => err))
    );
  }


  changePassword(payload: { currentPassword: string; newPassword: string; confirmPassword: string }): Observable<any> {
    const baseUrl = (environment.apiBaseUrl || '').replace(/\/+$/, '');
    return this.http.post(`${baseUrl}/Loginaccount/ChangePassword`, payload);
  }

  private toBooleanFlag(value: unknown): boolean {
    return value === true || value === 1 ||
      (typeof value === 'string' && value.trim().toLowerCase() === 'true');
  }

  getCurrentUser(): User | null {
    try {
      const json = localStorage.getItem('CurrentUser');
      if (!json) return null;
      const user = JSON.parse(json) as User;
      // Accept both camelCase and PascalCase API/session payloads.
      user.isSpecialUser = this.toBooleanFlag(
        (user as any).isSpecialUser ?? (user as any).IsSpecialUser
      );
      user.isSuperAdmin = this.toBooleanFlag(
        (user as any).isSuperAdmin ?? (user as any).IsSuperAdmin
      );
      return user;
    } catch {
      return null;
    }
  }

  updateEnterprises(enterprises: string[], selectedEnterprise: string, selectedEnterpriseId?: string): void {
    const user = this.getCurrentUser();
    if (user) {
      user.enterprises = enterprises;
      user.selectedEnterprise = selectedEnterprise;
      if (selectedEnterpriseId !== undefined) {
        user.selectedEnterpriseId = selectedEnterpriseId;
      }
      try {
        localStorage.setItem('CurrentUser', JSON.stringify(user));
      } catch (e) {
        console.error('[AuthService] Error updating CurrentUser:', e);
      }
      this.currentUserSubject.next(user);
      // Notify all subscribers that the active enterprise has changed.
      this.enterpriseChangedSubject.next(selectedEnterprise);
    }
  }

  clearSelectedEnterprise(): void {
    localStorage.removeItem('SelectedEnterpriseId');
    localStorage.removeItem('SelectedEnterpriseName');

    const user = this.getCurrentUser();
    if (user) {
      user.enterprises = [];
      user.selectedEnterprise = undefined;
      user.selectedEnterpriseId = undefined;
      try {
        localStorage.setItem('CurrentUser', JSON.stringify(user));
      } catch (e) {
        console.error('[AuthService] Error clearing selected enterprise:', e);
      }
      this.currentUserSubject.next(user);
    }

    this.enterpriseChangedSubject.next(null);
  }

  getAccessToken(): string | null {
    const user = this.getCurrentUser();
    return user ? (user.token || user.accessToken || (user as any)?.Token || (user as any)?.token || this.accessToken) : this.accessToken;
  }

  isAuthenticated(): boolean {
    const user = this.getCurrentUser();
    return !!(user && (user.token || user.accessToken || (user as any)?.Token || (user as any)?.token));
  }

  isViewAsSession(): boolean {
    const user: any = this.getCurrentUser();
    return user?.isViewAsSession === true || user?.readOnlyViewAs === true;
  }

  beginViewAsSession(response: any): void {
    const current = this.getCurrentUser();
    if (!current || !response?.token) throw new Error('Unable to start the preview session.');

    // Preserve the subscriber session only for this browser tab.
    sessionStorage.setItem('DocFlexy.ViewAs.OriginalUser', JSON.stringify(current));
    sessionStorage.setItem('DocFlexy.ViewAs.EnterpriseId', localStorage.getItem('SelectedEnterpriseId') || '');

    const viewUser: any = {
      ...current,
      userid: response.userid,
      username: response.username,
      displayName: response.displayName || response.username,
      emailAddress: response.email,
      token: response.token,
      accessToken: response.token,
      selectedEnterpriseId: response.enterpriseId,
      selectedEnterprise: response.enterpriseName,
      isViewAsSession: true,
      readOnlyViewAs: true,
      viewedBy: response.viewedBy,
      viewAsExpiresAt: response.expiration,
      viewAsDepartmentIds: response.departmentIds || []
    };
    localStorage.setItem('CurrentUser', JSON.stringify(viewUser));
    localStorage.setItem('SelectedEnterpriseId', String(response.enterpriseId));
    localStorage.setItem('SelectedEnterpriseName', response.enterpriseName || '');
    this.accessToken = response.token;
    this.currentUserSubject.next(viewUser);
    this.isAuthenticatedSubject.next(true);
    this.enterpriseChangedSubject.next(response.enterpriseName || null);
  }

  returnFromViewAs(): boolean {
    const original = sessionStorage.getItem('DocFlexy.ViewAs.OriginalUser');
    if (!original) return false;
    try {
      const user = JSON.parse(original);
      localStorage.setItem('CurrentUser', JSON.stringify(user));
      const enterpriseId = sessionStorage.getItem('DocFlexy.ViewAs.EnterpriseId') || user.selectedEnterpriseId || '';
      if (enterpriseId) localStorage.setItem('SelectedEnterpriseId', enterpriseId);
      else localStorage.removeItem('SelectedEnterpriseId');
      if (user.selectedEnterprise) localStorage.setItem('SelectedEnterpriseName', user.selectedEnterprise);
      sessionStorage.removeItem('DocFlexy.ViewAs.OriginalUser');
      sessionStorage.removeItem('DocFlexy.ViewAs.EnterpriseId');
      this.accessToken = user.token || user.accessToken || null;
      this.currentUserSubject.next(user);
      this.isAuthenticatedSubject.next(!!this.accessToken);
      this.enterpriseChangedSubject.next(user.selectedEnterprise || null);
      return true;
    } catch {
      return false;
    }
  }

  async logout(): Promise<void> {
    sessionStorage.removeItem('DocFlexy.ViewAs.OriginalUser');
    sessionStorage.removeItem('DocFlexy.ViewAs.EnterpriseId');
    localStorage.removeItem('CurrentUser');
    localStorage.removeItem('SelectedEnterpriseId');
    localStorage.removeItem('SelectedEnterpriseName');
    this.accessToken = null;
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);
  }
}
