import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SubscriptionService } from '../../services/subscription.service';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-department-request',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <main class="department-page">
      <header class="page-heading">
        <div class="heading-icon"><i class="pi pi-sitemap"></i></div>
        <div class="heading-copy">
          <span class="eyebrow">ORGANIZATION SETTINGS</span>
          <h1>Department management</h1>
          <p>View approved departments and track department requests across your enterprises.</p>
        </div>
      </header>

      <div *ngIf="message" class="feedback success" role="status"><i class="pi pi-check-circle"></i><span>{{ message }}</span></div>
      <div *ngIf="error" class="feedback error" role="alert"><i class="pi pi-exclamation-circle"></i><span>{{ error }}</span></div>

      <section class="summary-grid" aria-label="Department status summary">
        <article class="summary-card approved"><span class="summary-icon"><i class="pi pi-check-circle"></i></span><div><strong>{{ countStatus('Approved') }}</strong><span>Approved departments</span></div></article>
        <article class="summary-card pending"><span class="summary-icon"><i class="pi pi-clock"></i></span><div><strong>{{ countStatus('Pending') }}</strong><span>Waiting for approval</span></div></article>
        <article class="summary-card rejected"><span class="summary-icon"><i class="pi pi-times-circle"></i></span><div><strong>{{ countStatus('Rejected') }}</strong><span>Rejected requests</span></div></article>
      </section>

      <section class="list-card">
        <div class="list-heading">
          <div><h2>Departments &amp; requests</h2><p>Existing departments and requests for all enterprises linked to your account.</p></div>
          <button type="button" class="refresh-btn" (click)="loadDepartments()" [disabled]="loading"><i class="pi" [ngClass]="loading ? 'pi-spin pi-spinner' : 'pi-refresh'"></i> Refresh</button>
        </div>

        <div *ngIf="loading" class="empty-state"><i class="pi pi-spin pi-spinner"></i><span>Loading department information…</span></div>
        <div *ngIf="!loading && !departments.length" class="empty-state"><i class="pi pi-sitemap"></i><strong>No departments found</strong><span>Approved departments and submitted requests will appear here.</span></div>

        <div class="department-list" *ngIf="!loading && departments.length">
          <article class="department-row" *ngFor="let item of departments">
            <span class="department-icon"><i class="pi" [ngClass]="item.itemType === 'Request' ? 'pi-hourglass' : 'pi-folder'"></i></span>
            <div class="department-info"><strong>{{ item.departmentName }}</strong><span>{{ item.enterpriseName }}</span><small *ngIf="item.createdUtc">{{ item.itemType === 'Request' ? 'Requested' : 'Created' }} {{ item.createdUtc | date:'mediumDate' }}</small><small class="review-note" *ngIf="item.reviewNotes">{{ item.reviewNotes }}</small></div>
            <span class="status-pill" [ngClass]="statusClass(item.status)">{{ item.status }}</span>
          </article>
        </div>
      </section>

      <section class="request-card">
        <button type="button" class="request-toggle" (click)="showForm = !showForm" [attr.aria-expanded]="showForm">
          <span class="request-toggle-icon"><i class="pi pi-plus"></i></span>
          <span><strong>Request another department</strong><small>Submit a new department for administrator approval.</small></span>
          <i class="pi" [ngClass]="showForm ? 'pi-chevron-up' : 'pi-chevron-down'"></i>
        </button>
        <form *ngIf="showForm" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field"><label for="enterpriseId">Enterprise <b>*</b></label><div class="input-shell"><i class="pi pi-building leading-icon"></i><select id="enterpriseId" formControlName="enterpriseId"><option value="" disabled>Select an enterprise</option><option *ngFor="let e of enterprises" [value]="e.EnterPriseID">{{ e.EnterpriseName }}</option></select></div><small class="validation" *ngIf="form.controls.enterpriseId.touched && form.controls.enterpriseId.invalid">Please select an enterprise.</small></div>
          <div class="field"><label for="departmentName">Department name <b>*</b></label><div class="input-shell"><i class="pi pi-folder leading-icon"></i><input id="departmentName" type="text" formControlName="departmentName" placeholder="For example, Human Resources" maxlength="200" autocomplete="off"></div><small class="hint">Choose a clear name that employees will easily recognize.</small><small class="validation" *ngIf="form.controls.departmentName.touched && form.controls.departmentName.invalid">Enter a department name (maximum 200 characters).</small></div>
          <div class="approval-note"><i class="pi pi-info-circle"></i><span>Your request will be sent to the DocFlexly administrator. The department will be available after approval.</span></div>
          <div class="form-actions"><button type="button" class="clear-btn" (click)="clearForm()" [disabled]="busy">Clear</button><button type="submit" class="submit-btn" [disabled]="busy || !enterprises.length || form.invalid"><i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-send'"></i>{{ busy ? 'Submitting request…' : 'Submit request' }}</button></div>
        </form>
      </section>
      <footer class="page-footnote"><i class="pi pi-lock"></i> Department access follows your enterprise permissions.</footer>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100%;color:#263b45}.department-page{max-width:1000px;margin:0 auto;padding:34px 22px 55px}.page-heading{display:flex;align-items:center;gap:15px;margin:0 0 22px}.heading-icon{width:50px;height:50px;flex:0 0 50px;display:grid;place-items:center;border-radius:14px;background:#e7f5f4;color:#078889;font-size:1.25rem}.eyebrow{display:block;color:#078889;font-size:.67rem;font-weight:750;letter-spacing:1.35px;margin-bottom:4px}h1{font-size:1.55rem;line-height:1.2;font-weight:750;margin:0 0 5px;color:#203743}.heading-copy p,.list-heading p{margin:0;color:#74828a;font-size:.86rem;line-height:1.5}.summary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:18px}.summary-card{display:flex;align-items:center;gap:13px;padding:17px 19px;background:#fff;border:1px solid #e1e8ea;border-radius:13px;box-shadow:0 5px 18px rgba(26,53,61,.035)}.summary-icon{width:39px;height:39px;display:grid;place-items:center;border-radius:11px;background:#f0f5f5;color:#078889;font-size:1.1rem}.summary-card.approved .summary-icon{background:#eaf8f0;color:#16804d}.summary-card.pending .summary-icon{background:#fff6e6;color:#b7791f}.summary-card.rejected .summary-icon{background:#fff0ef;color:#c0443b}.summary-card strong{display:block;font-size:1.45rem;line-height:1.2;color:#203743}.summary-card div>span{display:block;margin-top:3px;color:#74828a;font-size:.75rem}.list-card,.request-card{background:#fff;border:1px solid #e1e8ea;border-radius:15px;box-shadow:0 8px 25px rgba(26,53,61,.045);margin-bottom:17px}.list-card{padding:23px 25px}.list-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:15px;padding-bottom:17px;border-bottom:1px solid #edf1f2}.list-heading h2{font-size:1.02rem;font-weight:750;color:#2b414b;margin:0 0 5px}.refresh-btn{display:inline-flex;align-items:center;gap:7px;padding:8px 12px;border:1px solid #d7e0e3;border-radius:8px;background:#fff;color:#087f80;font-size:.77rem;font-weight:650;cursor:pointer}.refresh-btn:disabled{opacity:.55;cursor:wait}.department-row{display:flex;align-items:center;gap:13px;padding:15px 2px;border-bottom:1px solid #edf1f2}.department-row:last-child{border-bottom:0}.department-icon{width:39px;height:39px;flex:0 0 39px;display:grid;place-items:center;border-radius:10px;background:#eef7f6;color:#078889}.department-info{min-width:0;flex:1}.department-info strong{display:block;color:#2b414b;font-size:.86rem}.department-info>span{display:block;margin-top:3px;color:#74828a;font-size:.76rem}.department-info small{display:block;margin-top:4px;color:#929da2;font-size:.69rem}.department-info .review-note{color:#a15c24}.status-pill{white-space:nowrap;padding:5px 10px;border-radius:20px;font-size:.69rem;font-weight:700;background:#f0f3f5;color:#586a72}.status-pill.approved{background:#eaf8f0;color:#167447}.status-pill.pending{background:#fff5df;color:#986515}.status-pill.rejected{background:#fff0ef;color:#b42318}.status-pill.inactive{background:#f0f3f5;color:#687780}.empty-state{min-height:135px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#849198;font-size:.8rem}.empty-state>i{font-size:1.35rem;color:#078889}.empty-state strong{color:#40545d}.request-card{overflow:hidden}.request-toggle{width:100%;display:flex;align-items:center;gap:12px;padding:17px 20px;background:#fff;border:0;text-align:left;cursor:pointer;color:#2b414b}.request-toggle-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:10px;background:#eaf7f6;color:#078889}.request-toggle>span:nth-child(2){flex:1}.request-toggle strong,.request-toggle small{display:block}.request-toggle strong{font-size:.86rem}.request-toggle small{margin-top:4px;color:#849198;font-size:.73rem}.request-toggle>i{color:#7e8b92}.request-card form{display:flex;flex-direction:column;gap:17px;padding:3px 21px 21px;border-top:1px solid #edf1f2}.field{display:flex;flex-direction:column;gap:7px}.field label{font-size:.82rem;font-weight:650;color:#354b55}.field label b{color:#c0443b}.input-shell{position:relative;display:flex;align-items:center}.leading-icon{position:absolute;left:14px;color:#84939a;pointer-events:none}.input-shell input,.input-shell select{box-sizing:border-box;width:100%;height:45px;border:1px solid #d6dfe2;border-radius:9px;background:#fff;color:#293f49;padding:0 42px;font:inherit;font-size:.85rem;outline:none}.input-shell input:focus,.input-shell select:focus{border-color:#078889;box-shadow:0 0 0 3px rgba(7,136,137,.11)}.input-shell select{appearance:auto}.hint{font-size:.72rem;color:#87939a}.validation{font-size:.73rem;color:#b42318}.approval-note{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border:1px solid #d8eeec;border-radius:9px;background:#f1faf9;color:#536e72;font-size:.77rem;line-height:1.5}.approval-note i{color:#078889;margin-top:2px}.form-actions{display:flex;justify-content:flex-end;gap:10px}.submit-btn,.clear-btn{min-height:41px;padding:0 16px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:8px;font-size:.81rem;font-weight:650;cursor:pointer}.submit-btn{min-width:180px;background:#078889;color:#fff;border:1px solid #078889}.submit-btn:disabled{opacity:.55;cursor:not-allowed}.clear-btn{background:#fff;color:#52636b;border:1px solid #d7e0e3}.feedback{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border-radius:9px;margin:0 0 14px;font-size:.81rem}.feedback.success{background:#eaf8f0;border:1px solid #ccebd9;color:#167447}.feedback.error{background:#fff1f0;border:1px solid #f2d3d0;color:#b42318}.page-footnote{display:flex;justify-content:center;align-items:center;gap:8px;margin-top:16px;color:#8a969c;font-size:.72rem}.page-footnote i{color:#078889}@media(max-width:650px){.department-page{padding:24px 14px 40px}.summary-grid{grid-template-columns:1fr;gap:9px}.summary-card{padding:12px 15px}.list-card{padding:18px 15px}.list-heading{align-items:flex-start}.department-row{gap:9px}.status-pill{font-size:.65rem;padding:5px 7px}.request-toggle{padding:14px}.form-actions{flex-direction:column-reverse}.form-actions button{width:100%}h1{font-size:1.35rem}}
  `]
})
export class DepartmentRequestComponent implements OnInit {
  form;
  enterprises: any[] = [];
  departments: any[] = [];
  loading = false;
  showForm = false;
  busy = false;
  message = '';
  error = '';

  constructor(fb: FormBuilder, private api: SubscriptionService, private auth: AuthService, private router: Router) {
    this.form = fb.group({
      enterpriseId: ['', Validators.required],
      departmentName: ['', [Validators.required, Validators.maxLength(200)]]
    });
  }

  ngOnInit(): void {
    this.api.getMyEnterprises().subscribe({
      next: rows => {
        this.enterprises = rows || [];
        if (this.enterprises.length === 1) this.form.patchValue({ enterpriseId: this.enterprises[0].EnterPriseID });
      },
      error: () => this.error = 'Unable to load your enterprises. Please refresh and try again.'
    });
    this.loadDepartments();
  }

  loadDepartments(): void {
    this.loading = true;
    this.api.getMyDepartments().subscribe({
      next: rows => { this.departments = rows || []; this.loading = false; },
      error: () => { this.loading = false; this.error = 'Unable to load department status. Please refresh and try again.'; }
    });
  }

  countStatus(status: string): number {
    return this.departments.filter(x => String(x.status || '').toLowerCase() === status.toLowerCase()).length;
  }

  statusClass(status: string): string {
    const value = String(status || '').toLowerCase();
    if (value === 'approved') return 'approved';
    if (value === 'pending') return 'pending';
    if (value === 'rejected') return 'rejected';
    return 'inactive';
  }

  clearForm(): void {
    this.message = '';
    this.error = '';
    this.form.reset({
      enterpriseId: this.enterprises.length === 1 ? this.enterprises[0].EnterPriseID : '',
      departmentName: ''
    });
  }

  submit(): void {
    this.message = '';
    this.error = '';
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy = true;
    const payload = {
      ...this.form.value,
      enterpriseId: Number(this.form.value.enterpriseId)
    };

    this.api.requestDepartment(payload).subscribe({
      next: response => {
        this.busy = false;
        this.message = response?.message || 'Your department request has been submitted successfully.';
        this.showForm = false;
        this.loadDepartments();
        this.form.patchValue({ departmentName: '' });
        this.form.controls.departmentName.markAsPristine();
        this.form.controls.departmentName.markAsUntouched();
      },
      error: err => {
        this.busy = false;
        this.error = err?.error?.message || 'Unable to submit the request. Please try again.';
      }
    });
  }
}
