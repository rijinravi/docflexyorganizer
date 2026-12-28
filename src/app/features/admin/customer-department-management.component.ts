import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-customer-department-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <main class="page">
    <header class="heading">
      <div><span class="eyebrow">ENTERPRISE SETTINGS</span><h1>Department settings</h1><p>Rename departments, choose their colour and control whether they are visible to enterprise users.</p></div>
      <button class="refresh" (click)="load()" [disabled]="loading"><i class="pi pi-refresh"></i> Refresh</button>
    </header>
    <div *ngIf="error" class="notice error">{{error}}</div><div *ngIf="message" class="notice success">{{message}}</div>
    <section class="panel enterprise-panel" *ngIf="enterprises.length">
      <label class="field-label" for="enterpriseSelect">Your enterprise</label>
      <select id="enterpriseSelect" [(ngModel)]="selectedEnterpriseId" (ngModelChange)="onEnterpriseChange()"><option *ngFor="let e of enterprises" [ngValue]="e.enterpriseId">{{e.enterpriseName}}</option></select>
    </section>
    <section class="panel department-panel" *ngIf="selectedEnterpriseId">
      <div class="section-title"><div><h2>Departments</h2><p>Create and manage departments for the selected enterprise. New departments are available immediately.</p></div><span class="count">{{departments.length}} departments</span></div>
      <div class="create-row">
        <div class="create-field"><label for="newDepartmentName">New department name</label><input id="newDepartmentName" [(ngModel)]="newDepartmentName" maxlength="100" placeholder="e.g. Finance, Human Resources" (keyup.enter)="createDepartment()" /></div>
        <div class="create-field"><label for="newDepartmentColor">Colour</label><input id="newDepartmentColor" type="color" [(ngModel)]="newDepartmentColor" /></div>
        <button class="create-button" type="button" (click)="createDepartment()" [disabled]="creating || !newDepartmentName.trim()"><i class="pi" [ngClass]="creating ? 'pi-spin pi-spinner' : 'pi-plus'"></i> {{creating ? 'Creating...' : 'Create department'}}</button>
      </div>
      <p class="create-hint">No approval is required. The department will be created under the selected enterprise.</p>
      <input class="search" type="search" [(ngModel)]="departmentSearch" placeholder="Search departments..." aria-label="Search departments" />
      <div class="department-list" *ngIf="filteredDepartments.length; else noDepartments">
        <article class="department-card" *ngFor="let d of filteredDepartments">
          <span class="color-chip" [style.background]="safeColor(d.departmentColor)"></span>
          <div class="department-info"><strong>{{d.departmentName}}</strong><small>{{d.isVisible ? 'Visible to users' : 'Hidden from users'}}</small></div>
          <span class="visibility" [class.hidden-state]="!d.isVisible">{{d.isVisible ? 'Visible' : 'Hidden'}}</span>
          <span class="document-count">{{d.documentCount || 0}} files</span>
          <button class="edit-button" (click)="startEdit(d)"><i class="pi pi-pencil"></i> Edit</button>
          <button *ngIf="d.canDelete" class="delete-button" (click)="openDelete(d)" [disabled]="deleteLoading || deleting"><i class="pi pi-trash"></i> Delete</button>
        </article>
      </div>
      <ng-template #noDepartments><div class="empty">{{departmentSearch ? 'No departments match your search.' : 'No departments are available for this enterprise.'}}</div></ng-template>
    </section>
    <section class="panel edit-panel" *ngIf="editingDepartment">
      <div class="section-title"><div><h2>Edit department</h2><p>Update the department name, colour and visibility.</p></div><button class="close" (click)="cancelEdit()" aria-label="Close">×</button></div>
      <div class="form-grid">
        <div class="field"><label for="departmentName">Department name</label><input id="departmentName" [(ngModel)]="editName" maxlength="100" placeholder="Enter department name" /></div>
        <div class="field"><label for="departmentColor">Department colour</label><div class="color-control"><input id="departmentColor" type="color" [(ngModel)]="editColor" /><span>{{editColor}}</span></div></div>
      </div>
      <label class="visibility-control"><input type="checkbox" [(ngModel)]="editVisible" /><span><strong>Show department</strong><small>When disabled, this department is hidden from normal enterprise users. It can be made visible again at any time.</small></span></label>
      <div class="form-error" *ngIf="editError">{{editError}}</div>
      <div class="actions"><button class="cancel" (click)="cancelEdit()" [disabled]="saving">Cancel</button><button class="save" (click)="saveDepartment()" [disabled]="saving">{{saving ? 'Saving...' : 'Save changes'}}</button></div>
    </section>
    <section class="panel empty-enterprise" *ngIf="!loading && !enterprises.length"><i class="pi pi-building"></i><strong>No enterprise is linked to your account.</strong><span>Contact the DocFlexly administrator if you believe this is incorrect.</span></section>
    <div *ngIf="loading" class="loading">Loading your department settings...</div>

    <div class="delete-backdrop" *ngIf="deleteDepartment" (click)="cancelDelete()">
      <section class="delete-dialog" role="dialog" aria-modal="true" aria-labelledby="deleteDepartmentTitle" (click)="$event.stopPropagation()">
        <div class="delete-icon"><i class="pi pi-folder-minus"></i></div>
        <span class="delete-eyebrow">DEPARTMENT MANAGEMENT</span>
        <h2 id="deleteDepartmentTitle">Delete department?</h2>
        <p class="delete-intro">Review the documents in <strong>{{deleteDepartment.departmentName}}</strong> before deleting this department.</p>

        <div class="delete-stats" *ngIf="deletePreview">
          <div><span>Active documents</span><strong>{{deletePreview.documentCount}}</strong></div>
          <div><span>Storage used</span><strong>{{deletePreview.totalStorageMb | number:'1.2-2'}} MB</strong></div>
        </div>

        <div class="delete-loading" *ngIf="deleteLoading"><i class="pi pi-spin pi-spinner"></i> Checking department contents...</div>

        <div class="delete-info" *ngIf="deletePreview && deletePreview.hasFileRecords">
          <i class="pi pi-info-circle"></i>
          <div><strong>Documents must be moved first</strong><span>This department cannot be deleted while it contains active or retained file records. Choose another active department in the same enterprise. Your documents and their content will be retained.</span><small *ngIf="deletePreview.archivedRecordCount">Includes {{deletePreview.archivedRecordCount}} previously deleted file record(s) that must also be reassigned.</small></div>
        </div>
        <div class="delete-info delete-info-safe" *ngIf="deletePreview && !deletePreview.hasFileRecords">
          <i class="pi pi-check-circle"></i>
          <div><strong>No documents found</strong><span>This department is empty and can be deleted. Other departments and enterprise documents will not be affected.</span></div>
        </div>

        <div class="delete-destination" *ngIf="deletePreview?.hasFileRecords">
          <label for="destinationDepartment">Move documents to</label>
          <select id="destinationDepartment" [(ngModel)]="selectedTargetDepartmentId">
            <option [ngValue]="null">Select destination department</option>
            <option *ngFor="let destination of deletePreview.destinations" [ngValue]="destination.departmentId">{{destination.departmentName}}</option>
          </select>
          <small *ngIf="!deletePreview.destinations?.length">There are no other active departments available. Create or activate another department before deleting this one.</small>
        </div>

        <div class="delete-error" *ngIf="deleteError">{{deleteError}}</div>
        <div class="delete-actions">
          <button type="button" class="delete-cancel" (click)="cancelDelete()" [disabled]="deleting">Cancel</button>
          <button type="button" class="delete-confirm" (click)="confirmDelete()"
            [disabled]="deleteLoading || deleting || !deletePreview || (deletePreview.hasFileRecords && (!selectedTargetDepartmentId || !deletePreview.destinations?.length))">
            <i class="pi" [ngClass]="deleting ? 'pi-spin pi-spinner' : 'pi-trash'"></i>
            {{deleting ? 'Processing...' : (deletePreview?.hasFileRecords ? 'Move documents & delete' : 'Delete department')}}
          </button>
        </div>
      </section>
    </div>
  </main>`,
  styles: [`:host{display:block}.department-panel{max-height:min(620px,calc(100vh - 330px));min-height:260px;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}.department-panel>.section-title{position:sticky;top:-20px;z-index:3;background:#fff;padding:8px 0 12px;margin-top:-8px}.department-panel::-webkit-scrollbar{width:9px}.department-panel::-webkit-scrollbar-track{background:#f1f5f6;border-radius:8px}.department-panel::-webkit-scrollbar-thumb{background:#b8c9ca;border:2px solid #f1f5f6;border-radius:8px}.department-panel::-webkit-scrollbar-thumb:hover{background:#829fa1}.page{max-width:1100px;margin:0 auto;padding:30px 26px 50px;color:#24363b}.heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}.eyebrow{font-size:10px;letter-spacing:1.4px;font-weight:750;color:#078889}h1{font-size:26px;margin:5px 0;font-weight:750}.heading p,.section-title p{margin:4px 0 0;color:#718087;font-size:13px}.refresh,.edit-button,.save,.cancel,.close{border:1px solid #dbe5e7;border-radius:8px;padding:9px 13px;background:#fff;color:#087d80;font-size:12px;font-weight:650;cursor:pointer}.panel{background:#fff;border:1px solid #e4eaec;border-radius:13px;padding:20px;margin-bottom:16px}.field-label,.field label{display:block;font-size:12px;font-weight:700;margin-bottom:7px}select,.search,.field input:not([type=color]){width:100%;padding:10px;border:1px solid #dbe5e7;border-radius:8px;background:#fff;color:#24363b}.enterprise-panel select{max-width:480px}.section-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}h2{font-size:16px;margin:0;font-weight:750}.count{background:#eef7f7;color:#087d80;border-radius:18px;padding:5px 9px;font-size:11px}.search{margin:0 0 12px}.create-row{display:grid;grid-template-columns:minmax(180px,1fr) 90px auto;gap:12px;align-items:end;padding:14px;margin:0 0 14px;background:#f7fbfb;border:1px solid #e1eeee;border-radius:10px}.create-field label{display:block;font-size:11px;font-weight:700;margin-bottom:6px}.create-field input:not([type=color]){box-sizing:border-box;width:100%;padding:10px;border:1px solid #dbe5e7;border-radius:8px}.create-field input[type=color]{width:48px;height:38px;padding:2px;border:1px solid #dbe5e7;border-radius:7px;background:#fff}.create-button{height:39px;padding:0 14px;border:1px solid #078889;border-radius:8px;background:#078889;color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}.create-button:disabled{opacity:.55;cursor:wait}.create-hint{margin:-5px 0 12px;color:#718087;font-size:11px}.department-card{display:flex;align-items:center;gap:12px;padding:13px 5px;border-bottom:1px solid #edf1f2}.department-card:last-child{border-bottom:0}.color-chip{width:13px;height:34px;border-radius:7px;flex:none}.department-info{display:flex;flex:1;min-width:0;flex-direction:column;gap:4px}.department-info strong{font-size:13px}.department-info small{font-size:11px;color:#718087}.visibility{font-size:10px;color:#16804a;background:#eaf8f0;padding:5px 9px;border-radius:16px}.visibility.hidden-state{color:#64748b;background:#f1f5f9}.edit-button{min-width:72px}.edit-panel{border-color:#cfe5e5}.close{font-size:20px;line-height:18px;padding:5px 10px;color:#64748b}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.field input{box-sizing:border-box}.color-control{display:flex;align-items:center;gap:10px;height:38px}.color-control input{width:48px;height:36px;padding:2px;border:1px solid #dbe5e7;border-radius:7px;background:#fff;cursor:pointer}.color-control span{font-size:12px;color:#64748b;text-transform:uppercase}.visibility-control{display:flex;align-items:flex-start;gap:11px;margin-top:20px;padding:14px;background:#f7fafb;border:1px solid #e8eef0;border-radius:9px;cursor:pointer}.visibility-control input{margin-top:3px;accent-color:#078889}.visibility-control span{display:flex;flex-direction:column;gap:4px}.visibility-control strong{font-size:12px}.visibility-control small{font-size:11px;color:#718087;line-height:1.5}.actions{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}.cancel{color:#475569}.save{background:#078889;color:#fff;border-color:#078889;min-width:120px}.save:disabled,.refresh:disabled{opacity:.6;cursor:wait}.notice{padding:11px 14px;border-radius:8px;margin-bottom:12px;font-size:12px}.error,.form-error{background:#fff0f0;color:#b42318}.success{background:#eaf8f0;color:#16804a}.form-error{padding:9px;border-radius:7px;font-size:12px;margin-top:12px}.empty,.loading{padding:22px;text-align:center;color:#718087;font-size:12px}.empty-enterprise{min-height:200px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;color:#718087}.empty-enterprise i{font-size:28px;color:#078889}.empty-enterprise strong{color:#40545a;font-size:14px}
.document-count{font-size:10px;color:#64748b;background:#f1f5f9;border-radius:16px;padding:5px 8px;white-space:nowrap}
.delete-button{border:1px solid #f2d6d4;border-radius:8px;padding:9px 12px;background:#fff7f6;color:#b93832;font-size:12px;font-weight:650;cursor:pointer;white-space:nowrap}
.delete-button:hover:not(:disabled){background:#ffefed;border-color:#e8b8b4}.delete-button:disabled{opacity:.55;cursor:wait}
.delete-backdrop{position:fixed;inset:0;z-index:1300;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.55);backdrop-filter:blur(3px)}
.delete-dialog{width:min(100%,490px);max-height:calc(100vh - 36px);overflow:auto;box-sizing:border-box;padding:25px;background:#fff;border:1px solid #e4eaec;border-radius:17px;box-shadow:0 24px 70px rgba(15,23,42,.25)}
.delete-icon{width:44px;height:44px;display:grid;place-items:center;border-radius:13px;background:#fff0ef;color:#bd4038;font-size:18px;margin-bottom:13px}
.delete-eyebrow{font-size:9px;letter-spacing:.8px;font-weight:800;color:#a65a52}
.delete-dialog h2{font-size:21px;margin:7px 0;color:#25343b;font-weight:760}
.delete-intro{font-size:12px;line-height:1.55;color:#718087;margin:7px 0 16px}
.delete-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.delete-stats>div{display:flex;flex-direction:column;gap:5px;padding:12px;border:1px solid #e5ebed;border-radius:10px;background:#f9fbfc}
.delete-stats span{font-size:10px;color:#718087}.delete-stats strong{font-size:17px;color:#293c43}
.delete-info{display:flex;align-items:flex-start;gap:10px;padding:12px;border-radius:10px;background:#fff8eb;color:#8a641f;font-size:11px;line-height:1.5}
.delete-info>i{font-size:15px;margin-top:1px;flex:none}.delete-info div{display:flex;flex-direction:column;gap:4px}.delete-info strong{font-size:11px}.delete-info span{color:#7c6b4a}
.delete-info-safe{background:#effaf4;color:#16764a}.delete-info-safe span{color:#527866}
.delete-destination{display:flex;flex-direction:column;gap:7px;margin-top:15px}
.delete-destination label{font-size:11px;font-weight:750;color:#354a50}
.delete-destination select{box-sizing:border-box;width:100%;min-height:40px;border:1px solid #dbe5e7;border-radius:8px;padding:9px 10px;background:#fff;color:#34484e;font-size:12px}
.delete-destination small{font-size:10px;line-height:1.45;color:#a15c14}
.delete-error{margin-top:12px;padding:9px 10px;border-radius:8px;background:#fff0f0;color:#b42318;font-size:11px}
.delete-loading{padding:13px 0;color:#718087;font-size:12px}.delete-loading i{margin-right:7px;color:#078889}
.delete-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:20px}
.delete-actions button{min-height:39px;border-radius:8px;padding:0 14px;font-size:12px;font-weight:700;cursor:pointer}
.delete-actions button:disabled{opacity:.55;cursor:wait}
.delete-cancel{border:1px solid #dbe5e7;background:#fff;color:#52636a}
.delete-confirm{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid #bd4038;background:#bd4038;color:#fff}
.delete-confirm:hover:not(:disabled){background:#a9342e}
@media(max-width:700px){.heading{align-items:flex-start;gap:12px}.form-grid{grid-template-columns:1fr}.department-card{flex-wrap:wrap}.department-info{min-width:calc(100% - 45px)}.visibility{margin-left:25px}.delete-dialog{padding:20px}.delete-actions{flex-direction:column-reverse}.delete-actions button{width:100%}}`]
})
export class CustomerDepartmentManagementComponent implements OnInit {
  private http = inject(HttpClient);
  private baseUrl = (environment.apiBaseUrl || '').replace(/\/+$/, '');
  enterprises: any[] = []; departments: any[] = [];
  selectedEnterpriseId: number | null = null; departmentSearch = '';
  editingDepartment: any = null; editName = ''; editColor = '#078889'; editVisible = true;
  loading = false; saving = false; error = ''; message = ''; editError = ''; newDepartmentName = ''; newDepartmentColor = '#078889'; creating = false;
  deleteDepartment: any = null;
  deletePreview: any = null;
  selectedTargetDepartmentId: number | null = null;
  deleteLoading = false;
  deleting = false;
  deleteError = '';
  get filteredDepartments(): any[] { const q=this.departmentSearch.trim().toLowerCase(); return !q?this.departments:this.departments.filter(d=>String(d.departmentName||'').toLowerCase().includes(q)); }
  ngOnInit(): void { this.load(); }
  load(): void { this.loading=true; this.error=''; this.http.get<any[]>(`${this.baseUrl}/CustomerDepartmentManagement/Enterprises`).subscribe({next: rows=>{this.enterprises=rows||[];if(!this.selectedEnterpriseId&&this.enterprises.length)this.selectedEnterpriseId=Number(this.enterprises[0].enterpriseId);this.loading=false;if(this.selectedEnterpriseId)this.loadDepartments();},error:e=>{this.loading=false;this.error=e.error?.message||'Unable to load your linked enterprises.';}}); }
  onEnterpriseChange(): void { this.editingDepartment=null;this.departments=[];this.loadDepartments(); }
  loadDepartments(): void { if(!this.selectedEnterpriseId)return;const p=new HttpParams().set('enterpriseId',String(this.selectedEnterpriseId));this.http.get<any[]>(`${this.baseUrl}/CustomerDepartmentManagement/Departments`,{params:p}).subscribe({next:r=>this.departments=(r||[]).map(d=>({...d,isVisible:d.isVisible!==false})),error:e=>this.error=e.error?.message||'Unable to load departments.'}); }
  createDepartment(): void {
    const name = this.newDepartmentName.trim();
    if (!this.selectedEnterpriseId || !name || this.creating) return;
    if (name.length > 100) { this.error = 'Department name cannot exceed 100 characters.'; return; }
    if (!this.isHex(this.newDepartmentColor)) { this.error = 'Choose a valid department colour.'; return; }
    this.creating = true; this.error = ''; this.message = '';
    this.http.post<any>(`${this.baseUrl}/CustomerDepartmentManagement/Departments`, {
      enterpriseId: this.selectedEnterpriseId, departmentName: name, departmentColor: this.newDepartmentColor
    }).subscribe({
      next: r => { this.creating = false; this.newDepartmentName = ''; this.message = r?.message || 'Department created successfully.'; this.loadDepartments(); },
      error: e => { this.creating = false; this.error = e.error?.message || 'Unable to create department.'; }
    });
  }
  startEdit(d:any):void {this.editingDepartment=d;this.editName=d.departmentName||'';this.editColor=this.isHex(d.departmentColor)?d.departmentColor:'#078889';this.editVisible=d.isVisible!==false;this.editError='';this.message='';}
  cancelEdit():void {this.editingDepartment=null;this.editError='';}
  safeColor(c:string):string{return this.isHex(c)?c:'#078889';}
  private isHex(c:string):boolean{return /^#[0-9a-fA-F]{6}$/.test(String(c||''));}
  openDelete(department: any): void {
    if (!department?.departmentId || !department.canDelete || this.deleteLoading || this.deleting) return;
    this.deleteDepartment = department;
    this.deletePreview = null;
    this.selectedTargetDepartmentId = null;
    this.deleteError = '';
    this.deleteLoading = true;
    this.http.get<any>(`${this.baseUrl}/CustomerDepartmentManagement/Departments/${department.departmentId}/delete-preview`)
      .subscribe({
        next: result => {
          this.deletePreview = result;
          this.deleteLoading = false;
        },
        error: err => {
          this.deleteLoading = false;
          this.deleteError = err?.error?.message || 'Unable to check this department before deletion.';
        }
      });
  }

  cancelDelete(): void {
    if (this.deleting) return;
    this.deleteDepartment = null;
    this.deletePreview = null;
    this.selectedTargetDepartmentId = null;
    this.deleteError = '';
  }

  confirmDelete(): void {
    if (!this.deleteDepartment || !this.deletePreview || this.deleting) return;
    if (this.deletePreview.hasFileRecords && !this.selectedTargetDepartmentId) {
      this.deleteError = 'Select a destination department before continuing.';
      return;
    }

    this.deleting = true;
    this.deleteError = '';
    const body = this.deletePreview.hasFileRecords
      ? { targetDepartmentId: Number(this.selectedTargetDepartmentId) }
      : {};
    this.http.post<any>(
      `${this.baseUrl}/CustomerDepartmentManagement/Departments/${this.deleteDepartment.departmentId}/delete`,
      body
    ).subscribe({
      next: result => {
        this.deleting = false;
        this.message = result?.message || 'Department deleted successfully.';
        this.deleteDepartment = null;
        this.deletePreview = null;
        this.selectedTargetDepartmentId = null;
        this.editingDepartment = null;
        this.loadDepartments();
      },
      error: err => {
        this.deleting = false;
        this.deleteError = err?.error?.message || 'Unable to delete this department. No changes were committed.';
      }
    });
  }

  saveDepartment():void {if(!this.editingDepartment)return;const name=this.editName.trim();if(!name){this.editError='Department name is required.';return;}if(name.length>100){this.editError='Department name cannot exceed 100 characters.';return;}if(!this.isHex(this.editColor)){this.editError='Choose a valid department colour.';return;}this.saving=true;this.editError='';this.error='';this.message='';const id=this.editingDepartment.departmentId;this.http.put<any>(`${this.baseUrl}/CustomerDepartmentManagement/Departments/${id}`,{departmentName:name,departmentColor:this.editColor,isVisible:this.editVisible}).subscribe({next:r=>{this.saving=false;this.message=r?.message||'Department settings updated.';this.editingDepartment=null;this.loadDepartments();},error:e=>{this.saving=false;this.editError=e.error?.message||'Unable to update department settings.';}});}
}
