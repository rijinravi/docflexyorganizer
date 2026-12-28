import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DashboardService, AuditLogItem } from '../../services/dashboard.service';

@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.scss'
})
export class AuditLogComponent implements OnInit {
  private dashboard = inject(DashboardService);
  enterpriseId = Number(localStorage.getItem('SelectedEnterpriseId') || 0);
  fromDate = '';
  toDate = '';
  category = '';
  search = '';
  page = 1;
  pageSize = 50;
  sortBy = 'occurredUtc';
  sortDirection: 'asc' | 'desc' = 'desc';
  totalRecords = 0;
  items: AuditLogItem[] = [];
  loading = false;
  error = '';

  ngOnInit(): void {
    const today = new Date();
    const start = new Date(today);
    start.setDate(start.getDate() - 30);
    this.fromDate = this.asDateInput(start);
    this.toDate = this.asDateInput(today);
    this.load();
  }

  private asDateInput(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  private localDateBoundaryUtc(dateValue: string, addDays = 0): string {
    const [year, month, day] = dateValue.split('-').map(Number);
    const localMidnight = new Date(year, month - 1, day + addDays, 0, 0, 0, 0);
    return localMidnight.toISOString();
  }

  load(): void {
    if (!this.enterpriseId) { this.error = 'Select an enterprise to view its audit history.'; return; }
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.items = [];
      this.totalRecords = 0;
      this.error = 'To date must be on or after From date.';
      return;
    }
    // A range starting after today's local calendar date cannot contain
    // any existing activity. Do not issue a request or leave stale results visible.
    const today = this.asDateInput(new Date());
    if (this.fromDate && this.fromDate > today) {
      this.items = [];
      this.totalRecords = 0;
      this.page = 1;
      this.error = '';
      this.loading = false;
      return;
    }
    this.loading = true;
    this.error = '';
    this.dashboard.getAuditLogs({
      enterpriseId: this.enterpriseId,
      fromDate: this.fromDate ? this.localDateBoundaryUtc(this.fromDate) : '',
      toDate: this.toDate ? this.localDateBoundaryUtc(this.toDate, 1) : '',
      category: this.category, search: this.search, page: this.page, pageSize: this.pageSize,
      sortBy: this.sortBy, sortDirection: this.sortDirection
    }).subscribe({
      next: result => {
        const response: any = result || {};
        this.items = (response.items || response.Items || []).map((row: any) => ({
          id: row.id ?? row.Id,
          occurredUtc: row.occurredUtc ?? row.OccurredUtc ?? row.occurredUTC ?? row.OccurredUTC,
          actorName: row.actorName ?? row.ActorName ?? row.actor ?? row.Actor ?? '',
          action: row.action ?? row.Action ?? '',
          category: row.category ?? row.Category ?? '',
          entityType: row.entityType ?? row.EntityType,
          entityName: row.entityName ?? row.EntityName ?? '',
          details: row.details ?? row.Details ?? '',
          departmentId: row.departmentId ?? row.DepartmentId,
          documentId: row.documentId ?? row.DocumentId
        }));
        this.totalRecords = response.totalRecords ?? response.TotalRecords ?? this.items.length;
        this.loading = false;
      },
      error: err => { this.items = []; this.totalRecords = 0; this.error = err?.error?.message || 'Unable to load audit history.'; this.loading = false; }
    });
  }

  applyFilters(): void { this.page = 1; this.load(); }
  sortColumn(column: string): void {
    if (this.sortBy === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = column;
      this.sortDirection = column === 'occurredUtc' ? 'desc' : 'asc';
    }
    this.page = 1;
    this.load();
  }
  sortIndicator(column: string): string {
    if (this.sortBy !== column) return '↕';
    return this.sortDirection === 'asc' ? '↑' : '↓';
  }
  clearFilters(): void {
    this.category = ''; this.search = '';
    const today = new Date(); const start = new Date(today); start.setDate(start.getDate() - 30);
    this.fromDate = this.asDateInput(start); this.toDate = this.asDateInput(today);
    this.page = 1; this.load();
  }
  get totalPages(): number { return Math.max(1, Math.ceil(this.totalRecords / this.pageSize)); }
  get showingTo(): number { return Math.min(this.page * this.pageSize, this.totalRecords); }
  previous(): void { if (this.page > 1) { this.page--; this.load(); } }
  next(): void { if (this.page < this.totalPages) { this.page++; this.load(); } }
  formatAction(action: string): string { return (action || '').replace(/([A-Z])/g, ' $1').trim(); }
}
