import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { DashboardService } from '../../services/dashboard.service';
import { SubscriptionService } from '../../services/subscription.service';

@Component({
  selector: 'app-manage-team',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './manage-team.component.html',
  styleUrl: './manage-team.component.scss'
})
export class ManageTeamComponent implements OnInit {
  private auth = inject(AuthService);
  private subscriptions = inject(SubscriptionService);
  private dashboard = inject(DashboardService);

  enterpriseId = 0;
  team: any = null;
  departments: any[] = [];
  loading = false;
  saving = false;
  error = '';
  success = '';
  name = '';
  email = '';
  mobileNumber = '';
  showMobileNumber = false;
  selectedDepartmentIds: number[] = [];
  previewMember: any = null;
  startingPreview = false;
  removeMember: any = null;
  removingMember = false;

  ngOnInit(): void {
    const user: any = this.auth.getCurrentUser();
    this.enterpriseId = Number(localStorage.getItem('SelectedEnterpriseId') || user?.selectedEnterpriseId || 0);
    if (!this.enterpriseId) {
      this.error = 'Please select an enterprise before managing the team.';
      return;
    }
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.subscriptions.getTeam(this.enterpriseId).subscribe({
      next: data => {
        this.team = data;
        this.departments = data.departments || [];
        this.loading = false;
      },
      error: err => {
        this.loading = false;
        this.error = err?.status === 403
          ? 'Only the primary subscriber can manage team members for this enterprise.'
          : (err?.error?.message || 'Unable to load team details.');
      }
    });
  }

  toggleDepartment(id: number, checked: boolean): void {
    this.selectedDepartmentIds = checked
      ? [...this.selectedDepartmentIds, id]
      : this.selectedDepartmentIds.filter(x => x !== id);
  }

  invite(): void {
    this.error = '';
    this.success = '';
    if (!this.name.trim() || !this.email.trim()) {
      this.error = 'Enter the member name and email address.';
      return;
    }

    const normalizedEmail = this.email.trim().toLowerCase();
    const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;
    if (!emailPattern.test(normalizedEmail) || normalizedEmail.length > 254) {
      this.error = 'Enter a valid work email address, for example name@company.com.';
      return;
    }

    const normalizedMobile = (this.mobileNumber || '').trim();
    if (normalizedMobile) {
      const phoneDigits = normalizedMobile.replace(/\D/g, '');
      if (!/^[6-9][0-9]{9}$/.test(phoneDigits)) {
        this.error = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9, or leave it blank.';
        return;
      }
    }

    if (!this.selectedDepartmentIds.length) {
      this.error = 'Select at least one department.';
      return;
    }
    this.saving = true;
    this.subscriptions.inviteTeamMember({
      enterpriseId: this.enterpriseId,
      name: this.name.trim(),
      email: normalizedEmail,
      mobileNumber: normalizedMobile,
      departmentIds: this.selectedDepartmentIds
    }).subscribe({
      next: result => {
        this.saving = false;
        this.success = result?.message || 'Invitation processed.';
        this.name = ''; this.email = ''; this.mobileNumber = ''; this.showMobileNumber = false; this.selectedDepartmentIds = [];
        this.load();
      },
      error: err => {
        this.saving = false;
        const code = err?.error?.code;
        const conflictMessages: Record<string, string> = {
          EMAIL_ALREADY_IN_ENTERPRISE: 'This email is already linked to your enterprise. Check the Team members list.',
          EMAIL_ALREADY_REGISTERED: 'This email is already registered with another enterprise. A DocFlexly account can belong to only one enterprise.',
          MOBILE_ALREADY_REGISTERED: 'This mobile number is already registered with DocFlexly. Each mobile number can belong to only one user account.'
        };
        this.error = err?.error?.message || conflictMessages[code] || 'Unable to invite this member.';
      }
    });
  }

  toggleMemberDepartment(member: any, departmentId: number, checked: boolean): void {
    const currentIds: number[] = member.departmentIds || [];
    const ids = checked
      ? Array.from(new Set([...currentIds, departmentId]))
      : currentIds.filter(id => id !== departmentId);

    if (!ids.length) {
      this.error = 'Each active team member must have at least one department.';
      return;
    }

    this.error = '';
    this.subscriptions.updateTeamMemberDepartments(member.loginAccountId, {
      enterpriseId: this.enterpriseId, departmentIds: ids
    }).subscribe({
      next: () => {
        member.departmentIds = ids;
        this.success = 'Department access updated.';
      },
      error: err => {
        this.error = err?.error?.message || 'Unable to update department access.';
        this.load();
      }
    });
  }

  remove(member: any): void {
    if (!member?.loginAccountId || member.isOwner || this.removingMember) return;
    this.error = '';
    this.removeMember = member;
  }

  cancelRemove(): void {
    if (this.removingMember) return;
    this.removeMember = null;
  }

  confirmRemove(): void {
    const member = this.removeMember;
    if (!member?.loginAccountId || member.isOwner || this.removingMember) return;

    this.removingMember = true;
    this.error = '';
    this.subscriptions.removeTeamMember(member.loginAccountId, this.enterpriseId).subscribe({
      next: result => {
        this.removingMember = false;
        this.removeMember = null;
        this.success = result?.message || 'Team member removed.';
        this.load();
      },
      error: err => {
        this.removingMember = false;
        this.error = err?.error?.message || 'Unable to remove this member.';
      }
    });
  }

  viewAs(member: any): void {
    if (!member?.loginAccountId || member.isOwner || !member.isActive || this.startingPreview) return;
    this.error = '';
    this.previewMember = member;
  }

  cancelViewAs(): void {
    if (this.startingPreview) return;
    this.previewMember = null;
  }

  confirmViewAs(): void {
    const member = this.previewMember;
    if (!member?.loginAccountId || member.isOwner || !member.isActive || this.startingPreview) return;

    this.startingPreview = true;
    this.subscriptions.viewAsTeamMember(member.loginAccountId, this.enterpriseId).subscribe({
      next: response => {
        try {
          this.auth.beginViewAsSession(response);
          window.location.assign('/dashboard');
        } catch {
          this.startingPreview = false;
          this.previewMember = null;
          this.error = 'Unable to start the team member preview.';
        }
      },
      error: err => {
        this.startingPreview = false;
        this.previewMember = null;
        this.error = err?.error?.message || 'Unable to open this team member preview.';
      }
    });
  }

  resend(member: any): void {
    this.subscriptions.resendTeamActivation(member.loginAccountId, this.enterpriseId).subscribe({
      next: result => { this.success = result?.message || 'Activation email processed.'; },
      error: err => { this.error = err?.error?.message || 'Unable to resend activation.'; }
    });
  }

  isDepartmentSelected(member: any, id: number): boolean {
    return (member.departmentIds || []).includes(id);
  }
}
