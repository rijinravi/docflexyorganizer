import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { PublicClientApplication, AuthenticationResult, AuthError } from '@azure/msal-browser';
import { MSAL_CONFIG, LOGIN_REQUEST, GRAPH_ENDPOINTS } from '../core/config/azure.config';
import { BehaviorSubject } from 'rxjs';
import { AzureUser } from '../core/models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  private msalApplication: PublicClientApplication;
  private isInitialized = false;
  private accessToken: string | null = null;

  private currentUserSubject = new BehaviorSubject<AzureUser | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  private isAuthenticatedSubject = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this.isAuthenticatedSubject.asObservable();

  /** Emits the newly-selected enterprise name whenever the user switches enterprise. */
  private enterpriseChangedSubject = new BehaviorSubject<string | null>(null);
  public enterpriseChanged$ = this.enterpriseChangedSubject.asObservable();

  constructor() {
    this.msalApplication = new PublicClientApplication(MSAL_CONFIG);
    this.initializeMsal();
  }

  private async initializeMsal(): Promise<void> {
    try {
      await this.msalApplication.initialize();
    } catch (error) {
      console.error('[AuthService] MSAL initialization error:', error);
    }
  }

  async initializeAuth(): Promise<void> {
    try {
      let attempts = 0;
      while (!this.msalApplication.getAllAccounts && attempts < 20) {
        await this.delay(100);
        attempts++;
      }

      const result = await this.msalApplication.handleRedirectPromise();
      if (result?.accessToken) {
        this.accessToken = result.accessToken;
        await this.fetchUserProfile();
        this.isAuthenticatedSubject.next(true);
      }

      const accounts = this.msalApplication.getAllAccounts();
      if (accounts.length > 0) {
        await this.acquireTokenSilently(accounts[0]);
      }

      this.isInitialized = true;
    } catch (error) {
      console.error('[AuthService] initializeAuth error:', error);
      this.isInitialized = true;
    }
  }

  async loginWithAzure(): Promise<boolean> {
    try {
      const loginResult: AuthenticationResult =
        await this.msalApplication.loginPopup(LOGIN_REQUEST);

      if (loginResult?.accessToken) {
        this.accessToken = loginResult.accessToken;
        await this.fetchUserProfile();
        this.isAuthenticatedSubject.next(true);
        return true;
      }

      return false;
    } catch (error) {
      console.error('[AuthService] Login error:', error);
      if (error instanceof AuthError) {
        console.error('[AuthService] AuthError code:', error.errorCode);
      }
      return false;
    }
  }

  private fetchUserProfile(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.accessToken) {
        reject(new Error('No access token'));
        return;
      }

      const headers = new HttpHeaders({
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json'
      });

      this.http.get<AzureUser>(GRAPH_ENDPOINTS.meWithSelect, { headers }).subscribe({
        next: (profile) => {
          profile.accessToken = this.accessToken!;

          try {
            const accounts: any[] = this.msalApplication.getAllAccounts();
            if (accounts.length > 0) {
              const acct = accounts[0] as any;
              // profile.mail = "srikanth.kusumba@jiviconsulting.com";
              profile.tenantId = acct?.idTokenClaims?.tid || acct?.tenantId;
            }
          } catch { }

          this.currentUserSubject.next(profile);
          localStorage.setItem('CurrentUser', JSON.stringify(profile));
          resolve();
        },
        error: (err) => {
          console.error('[AuthService] Graph API error:', err);
          reject(err);
        }
      });
    });
  }

  private async acquireTokenSilently(account: any): Promise<void> {
    try {
      const result = await this.msalApplication.acquireTokenSilent({
        ...LOGIN_REQUEST,
        account
      });
      if (result?.accessToken) {
        this.accessToken = result.accessToken;
        this.isAuthenticatedSubject.next(true);
      }
    } catch (error) {
      console.error('[AuthService] Silent token error:', error);
    }
  }

  getCurrentUser(): AzureUser | null {
    const json = localStorage.getItem('CurrentUser');
    if (!json) return null;
    try {
      return JSON.parse(json) as AzureUser;
    } catch {
      return null;
    }
  }

  updateTenantId(tenantId: string): void {
    const user = this.getCurrentUser();
    if (user) {
      user.tenantId = tenantId;
      localStorage.setItem('CurrentUser', JSON.stringify(user));
      this.currentUserSubject.next(user);
    }
  }

  updateEnterprises(enterprises: string[], selectedEnterprise: string, enterpriseProfiles?: any[]): void {
    const user = this.getCurrentUser();
    if (user) {
      user.enterprises = enterprises;
      user.selectedEnterprise = selectedEnterprise;
      if (enterpriseProfiles !== undefined) {
        user.enterpriseProfiles = enterpriseProfiles;
      }
      localStorage.setItem('CurrentUser', JSON.stringify(user));
      this.currentUserSubject.next(user);
      // Notify all subscribers that the active enterprise has changed.
      this.enterpriseChangedSubject.next(selectedEnterprise);
    }
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  isAuthenticated(): boolean {
    // Check MSAL accounts (persisted in localStorage by MSAL) OR cached user profile.
    // Do NOT require in-memory accessToken — it is lost on page refresh.
    try {
      if (this.msalApplication.getAllAccounts().length > 0) return true;
    } catch { }
    return !!localStorage.getItem('CurrentUser');
  }

  async logout(): Promise<void> {
    localStorage.removeItem('CurrentUser');
    this.accessToken = null;
    this.currentUserSubject.next(null);
    this.isAuthenticatedSubject.next(false);

    const accounts = this.msalApplication.getAllAccounts();
    if (accounts.length > 0) {
      await this.msalApplication.logout({
        account: accounts[0],
        onRedirectNavigate: () => false
      });
    }
  }

  getMsalApplication(): PublicClientApplication {
    return this.msalApplication;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
