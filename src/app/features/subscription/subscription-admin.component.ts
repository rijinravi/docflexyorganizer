import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SubscriptionService } from '../../services/subscription.service';

@Component({
  selector: 'app-subscription-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="approval-page">
      <header class="page-heading">
        <div><span class="eyebrow">ADMINISTRATION</span><h1>Subscription approvals</h1>
          <p>Review enterprise onboarding requests.</p></div>
        <button class="refresh-btn" type="button" (click)="load()"><i class="pi pi-refresh"></i> Refresh</button>
      </header>

      <section class="approval-section">
        <div class="section-heading"><div><h2>Enterprise requests</h2><p>Review and activate new organizations.</p></div>
          <span class="count">{{filteredEnterpriseRequests.length}} of {{enterpriseRequests.length}} requests</span></div>
        <input class="request-search" type="search" [(ngModel)]="enterpriseSearch" placeholder="Search enterprise name, email or status..." aria-label="Search enterprise requests" />
        <div *ngIf="!filteredEnterpriseRequests.length" class="empty-state"><i class="pi pi-building"></i><strong>No enterprise requests</strong><span>New enterprise submissions will appear here.</span></div>
        <article *ngFor="let r of filteredEnterpriseRequests" class="request-card">
          <div class="request-icon enterprise-icon"><i class="pi pi-building"></i></div>
          <div class="request-main"><strong>{{r.enterpriseName}}</strong><span>{{r.email}}</span></div>
          <span class="status" [ngClass]="statusClass(r.status)">{{r.status}}</span>
          <div class="request-actions">
            <button *ngIf="r.status==='Pending'" class="approve-btn" (click)="approveEnterprise(r.id)">Approve</button>
            <button *ngIf="r.status==='Pending'" class="reject-btn" (click)="rejectEnterprise(r.id)">Reject</button>
            <button *ngIf="r.status==='Approved'" class="secondary-btn" (click)="resendActivation(r.id)"><i class="pi pi-envelope"></i> Resend activation</button>
          </div>
        </article>
      </section>


      <div *ngIf="message" class="feedback success"><i class="pi pi-check-circle"></i>{{message}}</div>
      <div *ngIf="error" class="feedback error"><i class="pi pi-exclamation-circle"></i>{{error}}</div>
    </main>
  `,
  styles: [`
    :host{display:block}.approval-page{max-width:1200px;margin:0 auto;padding:30px 26px 50px;color:#24363b}
    .page-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:28px}
    .eyebrow{font-size:.68rem;letter-spacing:1.4px;font-weight:750;color:#078889}
    h1{font-size:1.65rem;font-weight:750;margin:5px 0}.page-heading p,.section-heading p{margin:4px 0 0;color:#718087;font-size:.88rem}
    .refresh-btn,.secondary-btn,.approve-btn,.reject-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:8px;padding:9px 13px;font-size:.8rem;font-weight:650;cursor:pointer}
    .refresh-btn,.secondary-btn{background:#fff;border:1px solid #dbe5e7;color:#087d80}.refresh-btn:hover,.secondary-btn:hover{background:#effafa}
    .request-search{width:100%;max-width:440px;height:38px;padding:0 12px;border:1px solid #dbe5e7;border-radius:8px;margin:0 0 10px;font-size:.82rem;outline-color:#078889}.approval-section{background:#fff;border:1px solid #e4eaec;border-radius:14px;padding:20px;margin:18px 0;box-shadow:0 4px 16px rgba(18,52,59,.035)}
    .section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
    h2{font-size:1.05rem;font-weight:750;margin:0}.count{border-radius:20px;padding:5px 10px;background:#f0f7f7;color:#087d80;font-size:.72rem;font-weight:700;white-space:nowrap}
    .request-card{display:flex;align-items:center;gap:14px;padding:14px;border:1px solid #e7edef;border-radius:11px;margin-top:10px;min-width:0}
    .request-icon{width:40px;height:40px;display:grid;place-items:center;flex:0 0 40px;border-radius:10px;font-size:1rem}
    .enterprise-icon{background:#e8f5f5;color:#087d80}.department-icon{background:#eef2ff;color:#4f5db8}
    .request-main{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}.request-main strong{font-size:.88rem}.request-main span{font-size:.78rem;color:#718087;overflow-wrap:anywhere}
    .status{font-size:.72rem;font-weight:700;border-radius:20px;padding:5px 10px;background:#f1f5f9;color:#475569;white-space:nowrap}
    .status-approved{background:#eaf8f0;color:#16804a}.status-pending{background:#fff7e6;color:#9a6700}.status-rejected{background:#fff0f0;color:#b42318}
    .request-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
    .approve-btn{background:#078889;color:#fff;border:1px solid #078889}.approve-btn:hover{background:#066f71}
    .reject-btn{background:#fff;color:#b42318;border:1px solid #f0caca}.reject-btn:hover{background:#fff5f5}
    .empty-state{display:flex;align-items:center;flex-direction:column;gap:7px;padding:28px 12px;color:#718087;text-align:center}
    .empty-state i{font-size:1.5rem;color:#9aabad}.empty-state strong{font-size:.86rem;color:#40545a}.empty-state span{font-size:.78rem}
    .feedback{display:flex;align-items:center;gap:9px;padding:12px 14px;border-radius:9px;font-size:.82rem;margin:12px 0}
    .success{background:#eaf8f0;color:#16804a}.error{background:#fff0f0;color:#b42318}
    @media(max-width:760px){.approval-page{padding:20px 14px}.page-heading{align-items:flex-start}.request-card{flex-wrap:wrap}.request-main{flex-basis:calc(100% - 60px)}.status{margin-left:54px}.request-actions{width:100%;justify-content:flex-start;margin-left:54px}.approval-section{padding:15px}}
  `]
})
export class SubscriptionAdminComponent implements OnInit {
  enterpriseRequests: any[] = [];
  message = '';
  error = '';
  enterpriseSearch = '';

  get filteredEnterpriseRequests(): any[] {
    const q = this.enterpriseSearch.trim().toLowerCase();
    return !q ? this.enterpriseRequests : this.enterpriseRequests.filter(r => [r.enterpriseName, r.email, r.status].some(v => String(v || '').toLowerCase().includes(q)));
  }


  constructor(private api: SubscriptionService) {}
  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.getEnterpriseRequests().subscribe({ next: x => this.enterpriseRequests = x || [], error: () => this.error = 'Unable to load enterprise requests.' });
  }
  statusClass(status: string): string {
    const value = (status || '').toLowerCase();
    return value === 'approved' ? 'status-approved' : value === 'pending' ? 'status-pending' : value === 'rejected' ? 'status-rejected' : '';
  }
  approveEnterprise(id: number): void {
    this.api.approveEnterprise(id).subscribe({ next: r => { this.message = r.activationEmailSent ? 'Approved. Activation email sent.' : 'Approved, but SMTP email was not sent. Configure SMTP and resend activation.'; this.load(); }, error: e => this.error = e.error?.message || 'Approval failed.' });
  }
  rejectEnterprise(id: number): void { this.api.rejectEnterprise(id, 'Rejected by administrator').subscribe({ next: () => this.load(), error: () => this.error = 'Rejection failed.' }); }
  resendActivation(id: number): void { this.api.resendActivation(id).subscribe({ next: r => this.message = r.message, error: () => this.error = 'Unable to resend activation email.' }); }
  approveDepartment(id: number): void { this.api.approveDepartment(id).subscribe({ next: () => { this.message = 'Department approved.'; this.load(); }, error: () => this.error = 'Approval failed.' }); }
  rejectDepartment(id: number): void { this.api.rejectDepartment(id, 'Rejected by administrator').subscribe({ next: () => this.load(), error: () => this.error = 'Rejection failed.' }); }
}
