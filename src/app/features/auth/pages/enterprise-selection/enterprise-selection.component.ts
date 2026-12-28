import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../../services/auth.service';
import { environment } from '../../../../../environments/environment';
import { DashboardService, Department } from '../../../../services/dashboard.service';
import { SubscriptionService } from '../../../../services/subscription.service';

export interface Enterprise {
  EnterPriseID: number;
  EnterpriseName: string;
  EnterpriseKey: string;
  PrimaryAddressLine1?: string;
  PrimaryCity?: string;
  PrimaryState?: string;
  IsActive?: number;
  CreatedDate?: string;
  TotalStorageBytes?: number;
  TotalStorageMB?: number;
  DocumentCount?: number;
}

@Component({
  selector: 'app-enterprise-selection',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './enterprise-selection.component.html',
  styleUrl: './enterprise-selection.component.scss'
})
export class EnterpriseSelectionComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private router = inject(Router);
  private dashboardService = inject(DashboardService);
  private subscriptionService = inject(SubscriptionService);

  enterprises: Enterprise[] = [];
  filteredEnterprises: Enterprise[] = [];
  searchQuery = '';
  selectedEnterprise: string = '';
  isLoading = false;
  error = '';
  selectedEnterpriseId: number | null = null;
  departments: Department[] = [];
  isDashboardLoading = false;
  dashboardError = '';
  storageAllowanceMB: number | null = null;
  isStoragePlanLoading = false;
  storagePlanUnavailable = false;
  teamOverview: any = null;
  isTeamOverviewLoading = false;

  get teamSeatsRemaining(): number {
    return Math.max(0, Number(this.teamOverview?.remainingSlots ?? 0));
  }
  get teamSeatsUsedPercent(): number {
    const limit = Number(this.teamOverview?.memberLimit ?? 0);
    return limit > 0 ? Math.min(100, Number(this.teamOverview?.memberCount ?? 0) * 100 / limit) : 0;
  }
  get teamExpiryDaysRemaining(): number | null {
    const expiry = this.teamOverview?.periodEndUtc;
    if (!expiry) return null;
    return Math.ceil((new Date(expiry).getTime() - Date.now()) / 86400000);
  }
  get teamExpiryWarning(): boolean {
    return this.teamExpiryDaysRemaining !== null && this.teamExpiryDaysRemaining <= 30;
  }

  get totalDepartments(): number { return this.departments.length; }
  get totalDocuments(): number { return this.departments.reduce((n, d) => n + Number(d.DocumentCount || 0), 0); }
  get totalStorageMB(): number { return this.departments.reduce((n, d) => n + Number(d.TotalStorageMB || 0), 0); }
  get storageDisplay(): string { return this.formatStorage(this.totalStorageMB); }
  get storageAllowanceDisplay(): string { return this.storageAllowanceMB === null ? 'Plan allowance unavailable' : this.formatStorage(this.storageAllowanceMB); }
  get remainingStorageMB(): number | null { return this.storageAllowanceMB === null ? null : Math.max(0, this.storageAllowanceMB - this.totalStorageMB); }
  get remainingStorageDisplay(): string {
    if (this.remainingStorageMB === null) return '—';
    // Keep enough precision that small usage is visible instead of rounding 4.9998 GB up to 5.00 GB.
    return this.remainingStorageMB >= 1024
      ? `${(this.remainingStorageMB / 1024).toFixed(4)} GB`
      : `${this.remainingStorageMB.toFixed(1)} MB`;
  }
  get storageUsedPercent(): number { return this.storageAllowanceMB && this.storageAllowanceMB > 0 ? Math.min(100, (this.totalStorageMB / this.storageAllowanceMB) * 100) : 0; }
  get storageUsedPercentLabel(): string {
    if (this.totalStorageMB <= 0 || !this.storageAllowanceMB) return '0%';
    return this.storageUsedPercent < 0.1 ? '<0.1%' : `${this.storageUsedPercent.toFixed(1)}%`;
  }
  get storageProgressWidthPercent(): number {
    return this.storageUsedPercent > 0 ? Math.max(this.storageUsedPercent, 0.15) : 0;
  }
  get storageBarColor(): string { return this.storageUsedPercent >= 95 ? '#dc2626' : this.storageUsedPercent >= 80 ? '#d97706' : '#0d9488'; }
  get storageDonutStyle(): { [key: string]: string } {
    const used = this.storageUsedPercent;
    return { background: `conic-gradient(${this.storageBarColor} 0% ${used}%, #e8eef2 ${used}% 100%)` };
  }
  private formatStorage(mb: number): string { return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(2)} GB`; }
  get departmentDistribution(): Array<{ id: number; name: string; count: number; color: string; percent: number }> {
    const rows = this.departments.map(d => ({ id: d.DepartmentId, name: d.DepartmentName, count: Number(d.DocumentCount || 0), color: this.getDepartmentColor(d), percent: 0 }));
    const total = rows.reduce((n, r) => n + r.count, 0);
    return rows.map(r => ({ ...r, percent: total ? Math.round(r.count * 100 / total) : 0 })).sort((a, b) => b.count - a.count);
  }
  get departmentDonutStyle(): { [key: string]: string } {
    const rows = this.departmentDistribution.filter(r => r.count > 0);
    if (!rows.length) return { background: '#e8eef2' };
    let cursor = 0;
    const segments = rows.map(r => { const start = cursor; cursor += r.count * 100 / Math.max(this.totalDocuments, 1); return `${r.color} ${start}% ${cursor}%`; });
    return { background: `conic-gradient(${segments.join(', ')})` };
  }
  get currentEnterprise(): Enterprise | undefined { return this.enterprises.find(e => e.EnterPriseID === this.selectedEnterpriseId); }

  getDepartmentColor(dept: Department): string {
    const color = (dept as any)?.DepartmentColor ?? (dept as any)?.departmentColor;
    return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#0d9488';
  }

  get userEmail(): string {
    const user = this.authService.getCurrentUser();
    return user?.mail ?? user?.userPrincipalName ?? user?.username ?? '';
  }

  ngOnInit(): void {
    const user = this.authService.getCurrentUser() as any;
    const isProductAdmin = user?.isSuperAdmin === true || user?.isSuperAdmin === 1 || user?.IsSuperAdmin === true || user?.IsSuperAdmin === 1;
    if (isProductAdmin) {
      this.router.navigate(['/product-subscriptions'], { replaceUrl: true });
      return;
    }
    this.fetchEnterprises();
  }

  async logout(): Promise<void> {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }

  fetchEnterprises(): void {
    this.isLoading = true;
    this.error = '';

    const user = this.authService.getCurrentUser();
    const loginAccountId = Number(user?.userid || 0);

    if (!loginAccountId) {
      this.enterprises = [];
      this.filteredEnterprises = [];
      this.selectedEnterprise = '';
      this.authService.clearSelectedEnterprise();
      this.error = 'Unable to identify your login account. Please sign in again.';
      this.isLoading = false;
      return;
    }

    const baseUrl = (environment.apiBaseUrl || '').replace(/\/+$/, '');
    this.http.get<Enterprise[]>(`${baseUrl}/Loginaccount/GetLoginAccountEnterPriseData/${loginAccountId}`).subscribe({
      next: (data) => {
        // The API returns active assignments only. Never substitute a mock enterprise:
        // doing so would make an unlinked organization appear accessible.
        const activeMemberships = (data || []).filter(e => e && Number(e.EnterPriseID) > 0);
        this.enterprises = activeMemberships;
        this.filteredEnterprises = [...activeMemberships];

        const savedEnterpriseId = localStorage.getItem('SelectedEnterpriseId');
        const savedMembership = activeMemberships.find(e => String(e.EnterPriseID) === savedEnterpriseId);

        if (savedMembership) {
          this.selectedEnterprise = savedMembership.EnterpriseName;
          this.selectedEnterpriseId = savedMembership.EnterPriseID;
        } else {
          this.selectedEnterprise = activeMemberships[0]?.EnterpriseName || '';
          this.selectedEnterpriseId = activeMemberships[0]?.EnterPriseID || null;
          if (savedEnterpriseId || user?.selectedEnterpriseId) {
            this.authService.clearSelectedEnterprise();
          }
        }

        if (this.selectedEnterpriseId) {
          this.activateEnterprise(this.selectedEnterpriseId, true);
        }

        if (!activeMemberships.length) {
          this.authService.clearSelectedEnterprise();
          this.error = 'You do not currently have access to any enterprise. Please contact your administrator.';
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error('[EnterpriseSelection] Unable to load enterprise memberships:', err);
        this.enterprises = [];
        this.filteredEnterprises = [];
        this.selectedEnterprise = '';
        this.authService.clearSelectedEnterprise();
        this.error = err?.status === 401 || err?.status === 403
          ? 'Your session is not authorized. Please sign in again.'
          : 'Unable to load your enterprise access. Please refresh the page or contact your administrator.';
        this.isLoading = false;
      }
    });
  }

  filterEnterprises(): void {
    const query = this.searchQuery.toLowerCase().trim();
    if (!query) {
      this.filteredEnterprises = [...this.enterprises];
    } else {
      this.filteredEnterprises = this.enterprises.filter(e => 
        e.EnterpriseName.toLowerCase().includes(query) ||
        e.EnterPriseID.toString().includes(query)
      );
    }
    
    if (!this.filteredEnterprises.find(e => e.EnterpriseName === this.selectedEnterprise) && this.filteredEnterprises.length > 0) {
      this.selectedEnterprise = this.filteredEnterprises[0].EnterpriseName;
    }
  }

  selectEnterprise(enterprise: Enterprise): void {
    this.activateEnterprise(enterprise.EnterPriseID, true);
  }

  onEnterpriseChange(value: string): void {
    const id = Number(value);
    if (id > 0) this.activateEnterprise(id, true);
  }

  private activateEnterprise(enterpriseId: number, persist: boolean): void {
    const enterprise = this.enterprises.find(e => e.EnterPriseID === enterpriseId);
    if (!enterprise) return;
    this.selectedEnterprise = enterprise.EnterpriseName;
    this.selectedEnterpriseId = enterprise.EnterPriseID;
    this.departments = [];
    this.dashboardError = '';
    this.storageAllowanceMB = null;
    this.storagePlanUnavailable = false;
    this.teamOverview = null;
    this.isTeamOverviewLoading = true;
    this.subscriptionService.getTeam(enterprise.EnterPriseID).subscribe({
      next: (team: any) => {
        this.teamOverview = team;
        this.isTeamOverviewLoading = false;
      },
      // Team summary is intentionally shown only when the API confirms primary-subscriber
      // permissions. A 403 for ordinary team members is expected and should stay silent.
      error: () => {
        this.teamOverview = null;
        this.isTeamOverviewLoading = false;
      }
    });
    this.isStoragePlanLoading = true;
    this.subscriptionService.getMySubscription(enterprise.EnterPriseID).subscribe({
      next: (subscription: any) => {
        const storageMb = Number(subscription?.storageMb ?? subscription?.StorageMb ?? 0);
        const storageGb = Number(subscription?.storageGb ?? subscription?.StorageGb ?? 0);
        this.storageAllowanceMB = storageMb > 0 ? storageMb : (storageGb > 0 ? storageGb * 1024 : null);
        this.storagePlanUnavailable = this.storageAllowanceMB === null;
        this.isStoragePlanLoading = false;
      },
      error: err => { console.warn('[EnterpriseDashboard] Unable to load subscription storage allowance', err); this.storageAllowanceMB = null; this.storagePlanUnavailable = true; this.isStoragePlanLoading = false; }
    });
    if (persist) {
      localStorage.setItem('SelectedEnterpriseId', String(enterprise.EnterPriseID));
      localStorage.setItem('SelectedEnterpriseName', enterprise.EnterpriseName);
      this.authService.updateEnterprises(this.enterprises.map(e => e.EnterpriseName), enterprise.EnterpriseName, String(enterprise.EnterPriseID));
    }
    this.isDashboardLoading = true;
    this.dashboardService.getDepartmentsByEnterpriseId(enterprise.EnterPriseID).subscribe({
      next: data => { this.departments = data || []; this.isDashboardLoading = false; },
      error: err => { console.error('[EnterpriseDashboard] Unable to load departments', err); this.dashboardError = 'Unable to load enterprise statistics. Please refresh the page.'; this.isDashboardLoading = false; }
    });
  }

  openDepartment(departmentId: number): void {
    if (!this.selectedEnterpriseId) return;
    this.router.navigate(['/dashboard', departmentId]);
  }

  openTeamManagement(): void {
    this.router.navigate(['/manage-team']);
  }

  onConfirm(): void {
    if (!this.selectedEnterprise) {
      this.error = 'Please select a project/enterprise.';
      return;
    }

    const enterpriseObj = this.enterprises.find(
      e => e.EnterpriseName === this.selectedEnterprise
    );

    // Only an enterprise returned by the current active-membership API is selectable.
    if (!enterpriseObj) {
      this.error = 'Selected enterprise is no longer available. Please refresh your access.';
      this.authService.clearSelectedEnterprise();
      return;
    }

    const enterpriseNames = this.enterprises.map(e => e.EnterpriseName);
    const id = enterpriseObj.EnterPriseID;

    localStorage.setItem('SelectedEnterpriseId', String(id));
    localStorage.setItem('SelectedEnterpriseName', enterpriseObj.EnterpriseName);

    this.authService.updateEnterprises(
      enterpriseNames,
      enterpriseObj.EnterpriseName,
      String(id)
    );

    this.router.navigate(['/dashboard']);
  }
}
