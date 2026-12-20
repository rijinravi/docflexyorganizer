import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminEnterprise } from '../admin/services/admin.service';
import { Component, OnInit, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { DashboardService, SearchAnalyticsResponse } from '../../services/dashboard.service';

@Component({
  selector: 'app-search-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './search-analytics.component.html',
  styleUrl: './search-analytics.component.scss'
})
export class SearchAnalyticsComponent implements OnInit {
  private dashboardService = inject(DashboardService);
  private authService = inject(AuthService);
  private adminService = inject(AdminService);

  data: SearchAnalyticsResponse | null = null;
  loading = false;
  error = '';
  selectedDays = 30;
  enterpriseId = 0;
  enterprises: AdminEnterprise[] = [];
  isProductAdmin = false;

  ngOnInit(): void {
    const user = this.authService.getCurrentUser() as any;
    this.isProductAdmin = this.asFlag(user?.isSuperAdmin ?? user?.IsSuperAdmin);
    const isSpecialUser = this.asFlag(user?.isSpecialUser ?? user?.IsSpecialUser);

    if (!this.isProductAdmin && !isSpecialUser) {
      this.error = 'You do not have permission to view Search Analytics.';
      return;
    }

    if (this.isProductAdmin) {
      this.adminService.getEnterprises().subscribe({
        next: rows => {
          this.enterprises = rows || [];
          if (!this.enterpriseId && this.enterprises.length) {
            this.enterpriseId = Number(this.enterprises[0].EnterPriseID);
            this.loadAnalytics();
          }
        },
        error: () => this.error = 'Unable to load enterprises for Search Analytics.'
      });
      return;
    }

    const storedId = localStorage.getItem('SelectedEnterpriseId');
    this.enterpriseId = Number(storedId || user?.selectedEnterpriseId || 0);
    if (!this.enterpriseId) {
      this.error = 'Select an enterprise before opening Search Analytics.';
      return;
    }
    this.loadAnalytics();
  }

  private asFlag(value: any): boolean {
    return value === true || value === 1 || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
  }

  onEnterpriseChange(value: string | number): void {
    this.enterpriseId = Number(value || 0);
    this.data = null;
    if (this.enterpriseId > 0) this.loadAnalytics();
  }

  loadAnalytics(): void {
    if (!this.enterpriseId) return;
    this.loading = true;
    this.error = '';
    this.dashboardService.getSearchAnalytics(this.enterpriseId, this.selectedDays).subscribe({
      next: result => {
        this.data = result;
        this.loading = false;
      },
      error: err => {
        this.data = null;
        this.loading = false;
        this.error = err?.status === 403
          ? 'Access denied. Special user permission is required.'
          : err?.error?.message || 'Unable to load search analytics. Please try again.';
      }
    });
  }

  setPeriod(days: number): void {
    if (this.selectedDays === days) return;
    this.selectedDays = days;
    this.loadAnalytics();
  }

  get maxDailySearches(): number {
    return Math.max(1, ...(this.data?.DailyTrend || []).map(x => x.Total));
  }

  barWidth(value: number, max: number): string {
    return `${Math.max(2, Math.round((value / Math.max(1, max)) * 100))}%`;
  }

  trackByDate(_index: number, item: { Date: string }): string {
    return item.Date;
  }
}
