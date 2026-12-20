import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SubscriptionService } from '../../services/subscription.service';

@Component({
  selector: 'app-product-subscriptions', standalone: true, imports: [CommonModule],
  template: `
  <main class="page">
    <header class="heading"><div><span class="eyebrow">PRODUCT ADMINISTRATION</span><h1>Enterprise subscriptions</h1><p>View subscription plans, payment status and renewal dates across DocFlexly.</p></div><button class="refresh" (click)="load()"><i class="pi pi-refresh"></i> Refresh</button></header>
    <div class="metrics"><article><span>Total subscriptions</span><strong>{{totalSubscriptions}}</strong></article><article><span>Active</span><strong>{{activeSubscriptions}}</strong></article><article><span>Pending payment / approval</span><strong>{{pendingSubscriptions}}</strong></article><article><span>Expired</span><strong>{{expiredSubscriptions}}</strong></article></div>
    <div class="error" *ngIf="error">{{error}}</div>
    <section class="panel"><div class="table-head"><h2>All enterprise subscriptions</h2><span>{{rows.length}} records</span></div>
      <div class="loading" *ngIf="loading">Loading subscriptions…</div>
      <div class="empty" *ngIf="!loading && !rows.length">No enterprise subscriptions were found.</div>
      <div class="table-wrap" *ngIf="!loading && rows.length"><table><thead><tr><th>Enterprise</th><th>Subscription owner</th><th>Plan</th><th>Storage</th><th>Amount</th><th>Status</th><th>Start / Created</th><th>Expiry / Renewal</th><th>Payment</th></tr></thead><tbody><tr *ngFor="let r of rows"><td><strong>{{r.enterpriseName || 'Enterprise pending'}}</strong><small>#{{r.enterpriseId || '—'}}</small></td><td>{{r.email}}</td><td>{{r.planCode}}</td><td>{{r.storageMb ? (r.storageMb + ' MB') : (r.storageGb + ' GB')}}</td><td>{{r.currency || 'INR'}} {{(r.amountPaise || 0)/100 | number:'1.2-2'}}</td><td><span class="status" [ngClass]="statusClass(r.status)">{{r.status}}</span></td><td>{{r.paidUtc || r.createdUtc | date:'mediumDate'}}</td><td>{{r.periodEndUtc ? (r.periodEndUtc | date:'mediumDate') : '—'}}</td><td>{{r.paymentStatus || 'Not recorded'}}</td></tr></tbody></table></div>
    </section>
  </main>`,
  styles: [`:host{display:block}.page{max-width:1450px;margin:auto;padding:30px 26px 50px;color:#24363b}.heading{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:24px}.eyebrow{font-size:.68rem;letter-spacing:1.3px;font-weight:750;color:#078889}h1{font-size:1.65rem;font-weight:750;margin:5px 0}p{margin:4px 0;color:#718087;font-size:.88rem}.refresh{border:1px solid #dbe5e7;background:#fff;color:#087d80;border-radius:8px;padding:9px 13px;cursor:pointer}.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:20px}.metrics article,.panel{background:#fff;border:1px solid #e4eaec;border-radius:13px;padding:18px;box-shadow:0 4px 16px rgba(18,52,59,.035)}.metrics span{display:block;color:#718087;font-size:.78rem}.metrics strong{display:block;font-size:1.6rem;margin-top:8px}.panel{padding:20px}.table-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:15px}.table-head h2{font-size:1.05rem;margin:0}.table-head span{font-size:.75rem;color:#718087}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;font-size:.8rem;white-space:nowrap}th{text-align:left;color:#66777d;background:#f7f9fa;font-weight:700}th,td{padding:12px 10px;border-bottom:1px solid #edf0f1}td small{display:block;color:#879499;margin-top:3px}.status{border-radius:20px;padding:5px 9px;background:#f1f5f9;color:#475569;font-size:.72rem;font-weight:700}.status-active{background:#eaf8f0;color:#16804a}.status-pending{background:#fff7e6;color:#9a6700}.status-expired,.status-failed{background:#fff0f0;color:#b42318}.loading,.empty{padding:30px;text-align:center;color:#718087}.error{padding:12px;background:#fff0f0;color:#b42318;border-radius:8px;margin-bottom:15px}@media(max-width:800px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.heading{align-items:flex-start;flex-direction:column}.page{padding:20px 14px}}`]
})
export class ProductSubscriptionsComponent implements OnInit {
  rows: any[] = [];
  loading = false;
  error = '';

  totalSubscriptions = 0;
  activeSubscriptions = 0;
  pendingSubscriptions = 0;
  expiredSubscriptions = 0;

  constructor(private api: SubscriptionService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';

    this.api.getAllEnterpriseSubscriptions().subscribe({
      next: (response: any) => {
        // API returns a summary object containing both `subscriptions` and `items`,
        // rather than a bare array. Accept either shape for compatibility.
        const payload = response || {};
        const records = Array.isArray(payload)
          ? payload
          : (Array.isArray(payload.subscriptions)
              ? payload.subscriptions
              : (Array.isArray(payload.items)
                  ? payload.items
                  : (Array.isArray(payload.data) ? payload.data : [])));

        this.rows = records.map((record: any) => ({
          ...record,
          paymentStatus: record.paymentStatus || record.latestPayment?.status || 'Not recorded'
        }));

        this.totalSubscriptions = this.numberOrFallback(
          payload.totalSubscriptions, payload.total, this.rows.length
        );
        this.activeSubscriptions = this.numberOrFallback(
          payload.active, payload.activeCount, this.count('Active')
        );
        this.pendingSubscriptions = this.numberOrFallback(
          payload.pending, payload.pendingCount, this.pendingCountFromRows()
        );
        this.expiredSubscriptions = this.numberOrFallback(
          payload.expired, payload.expiredCount, this.count('Expired')
        );

        this.loading = false;
      },
      error: (e: any) => {
        this.rows = [];
        this.totalSubscriptions = 0;
        this.activeSubscriptions = 0;
        this.pendingSubscriptions = 0;
        this.expiredSubscriptions = 0;
        this.error = e.error?.message || 'Unable to load enterprise subscriptions. Check Product Admin access.';
        this.loading = false;
      }
    });
  }

  private numberOrFallback(primary: any, secondary: any, fallback: number): number {
    const value = primary !== undefined && primary !== null ? primary : secondary;
    return value !== undefined && value !== null ? Number(value) : fallback;
  }

  count(status: string): number {
    return this.rows.filter(x =>
      String(x.status || '').toLowerCase() === status.toLowerCase()
    ).length;
  }

  get pendingCount(): number {
    return this.pendingCountFromRows();
  }

  private pendingCountFromRows(): number {
    return this.rows.filter(x =>
      ['pendingpayment', 'paid', 'enterprisepending', 'renewalpending', 'graceperiod']
        .includes(String(x.status || '').toLowerCase())
    ).length;
  }

  statusClass(status: string): string {
    const s = String(status || '').toLowerCase();
    return s === 'active' ? 'status-active'
      : s.includes('pending') || s === 'paid' ? 'status-pending'
      : s === 'expired' || s.includes('failed') || s === 'rejected' ? 'status-expired'
      : '';
  }
}
