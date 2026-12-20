import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminDepartment, AdminEnterprise, AdminService, AdminUser } from './services/admin.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss'
})
export class AdminComponent implements OnInit {
  private api = inject(AdminService);
  private auth = inject(AuthService);

  enterprises: AdminEnterprise[] = [];
  departments: AdminDepartment[] = [];
  enterpriseUsers: AdminUser[] = [];
  departmentUsers: AdminUser[] = [];

  selectedEnterpriseId: number | null = null;
  selectedDepartmentId: number | null = null;

  loading = false;
  departmentsLoading = false;
  usersLoading = false;
  saving = false;
  error = '';
  success = '';

  showEnterpriseForm = false;
  showDepartmentForm = false;
  showUserForm = false;
  enterpriseName = '';
  enterpriseEmail = '';
  enterpriseCity = '';
  departmentName = '';
  departmentColor = '#00878a';
  userFilter = '';

  newUsername = '';
  newUserEmail = '';
  newUserPassword = '';
  confirmUserPassword = '';
  newUserMobileNumber = '';
  newUserIsSpecialUser = false;
  showNewUserPassword = false;
  showConfirmUserPassword = false;
  showNewUserMobileNumber = false;

  get isSuperAdmin(): boolean {
    const user = this.auth.getCurrentUser() as any;
    const value = user?.isSuperAdmin ?? user?.IsSuperAdmin;
    return value === true || value === 1 || (typeof value === 'string' && value.toLowerCase() === 'true');
  }

  get passwordRequirements() {
    const value = this.newUserPassword || '';
    return {
      minLength: value.length >= 8,
      uppercase: /[A-Z]/.test(value),
      lowercase: /[a-z]/.test(value),
      number: /[0-9]/.test(value),
      special: /[^A-Za-z0-9\s]/.test(value)
    };
  }

  get passwordMeetsPolicy(): boolean {
    const r = this.passwordRequirements;
    return r.minLength && r.uppercase && r.lowercase && r.number && r.special;
  }

  get passwordsMatch(): boolean {
    return !!this.confirmUserPassword && this.newUserPassword === this.confirmUserPassword;
  }

  ngOnInit(): void {
    if (!this.isSuperAdmin) {
      this.error = 'Super Admin permission is required to manage enterprises, departments and user assignments.';
      return;
    }
    this.loadEnterprises();
  }

  loadEnterprises(): void {
    this.loading = true;
    this.error = '';

    this.api.getEnterprises().subscribe({
      next: rows => {
        this.enterprises = rows || [];
        this.loading = false;

        if (this.selectedEnterpriseId &&
            this.enterprises.some(x => Number(x.EnterPriseID) === this.selectedEnterpriseId)) {
          this.selectEnterprise(this.selectedEnterpriseId);
        } else if (this.selectedEnterpriseId) {
          this.clearSelection();
        }
      },
      error: err => {
        this.error = this.message(err);
        this.loading = false;
      }
    });
  }

  selectEnterprise(id: number): void {
    const enterpriseId = Number(id);
    if (!Number.isFinite(enterpriseId) || enterpriseId <= 0) return;

    this.selectedEnterpriseId = enterpriseId;
    this.selectedDepartmentId = null;
    this.departments = [];
    this.enterpriseUsers = [];
    this.departmentUsers = [];
    this.userFilter = '';
    this.error = '';
    this.success = '';
    this.departmentsLoading = true;
    this.usersLoading = true;

    // IMPORTANT: AdminController route is /Admin/Departments?enterpriseId={id}.
    this.api.getDepartments(enterpriseId).subscribe({
      next: rows => {
        // Ignore stale responses if the administrator selected another enterprise meanwhile.
        if (this.selectedEnterpriseId !== enterpriseId) return;
        this.departments = (rows || []).filter(x => x.Isactive !== false);
        this.departmentsLoading = false;
        console.log(`[Admin] Departments for enterprise ${enterpriseId}:`, this.departments);
      },
      error: err => {
        if (this.selectedEnterpriseId !== enterpriseId) return;
        this.departments = [];
        this.departmentsLoading = false;
        this.error = `Unable to load departments: ${this.message(err)}`;
        console.error('[Admin] getDepartments failed:', err);
      }
    });

    this.api.getEnterpriseUserCandidates(enterpriseId).subscribe({
      next: rows => {
        if (this.selectedEnterpriseId !== enterpriseId) return;
        this.enterpriseUsers = rows || [];
        this.usersLoading = false;
      },
      error: err => {
        if (this.selectedEnterpriseId !== enterpriseId) return;
        this.enterpriseUsers = [];
        this.usersLoading = false;
        this.error = this.message(err);
      }
    });
  }

  selectDepartment(id: number): void {
    const departmentId = Number(id);
    if (!Number.isFinite(departmentId) || departmentId <= 0) return;

    this.selectedDepartmentId = departmentId;
    this.departmentUsers = [];
    this.userFilter = '';
    this.error = '';
    this.usersLoading = true;

    const enterpriseId = this.selectedEnterpriseId;
    if (!enterpriseId) {
      this.usersLoading = false;
      this.error = 'Select an enterprise before managing department users.';
      return;
    }

    // Show enterprise members as candidates, then indicate whether each is linked
    // to this particular department.
    this.api.getDepartmentUsers(departmentId, enterpriseId).subscribe({
      next: rows => {
        if (this.selectedDepartmentId !== departmentId) return;
        this.departmentUsers = rows || [];
        this.usersLoading = false;
      },
      error: err => {
        if (this.selectedDepartmentId !== departmentId) return;
        this.departmentUsers = [];
        this.usersLoading = false;
        this.error = this.message(err);
      }
    });
  }

  createEnterprise(): void {
    if (!this.enterpriseName.trim()) return;
    this.saving = true;
    this.error = '';

    this.api.createEnterprise({
      EnterpriseName: this.enterpriseName.trim(),
      EmailAddress: this.enterpriseEmail.trim(),
      PrimaryCity: this.enterpriseCity.trim(),
      IsActive: 1
    }).subscribe({
      next: created => {
        this.success = 'Enterprise created.';
        this.enterpriseName = '';
        this.enterpriseEmail = '';
        this.enterpriseCity = '';
        this.showEnterpriseForm = false;
        this.saving = false;
        this.loadEnterprises();
        const newId = Number(created?.EnterPriseID ?? created?.enterPriseID);
        if (newId > 0) this.selectEnterprise(newId);
      },
      error: err => {
        this.error = this.message(err);
        this.saving = false;
      }
    });
  }

  createDepartment(): void {
    if (!this.selectedEnterpriseId || !this.departmentName.trim()) return;
    const enterpriseId = this.selectedEnterpriseId;
    this.saving = true;
    this.error = '';

    this.api.createDepartment(enterpriseId, this.departmentName.trim(), this.departmentColor).subscribe({
      next: () => {
        this.success = 'Department created.';
        this.departmentName = '';
        this.showDepartmentForm = false;
        this.saving = false;
        this.selectEnterprise(enterpriseId);
      },
      error: err => {
        this.error = this.message(err);
        this.saving = false;
      }
    });
  }

  createAndLinkEnterpriseUser(): void {
    if (!this.selectedEnterpriseId) return;

    const username = this.newUsername.trim();
    const email = this.newUserEmail.trim();
    const password = this.newUserPassword;

    if (!username || !email || !password) {
      this.error = 'Username, email address and password are required.';
      return;
    }
    if (!this.passwordMeetsPolicy) {
      this.error = 'Password does not meet all security requirements.';
      return;
    }
    if (password !== this.confirmUserPassword) {
      this.error = 'Password and confirm password do not match.';
      return;
    }

    const enterpriseId = this.selectedEnterpriseId;
    this.saving = true;
    this.error = '';
    this.success = '';

    this.api.createAndLinkEnterpriseUser({
      EnterpriseID: enterpriseId,
      Username: username,
      EmailAddress: email,
      Password: password,
      ConfirmPassword: this.confirmUserPassword,
      MobileNumber: this.newUserMobileNumber.trim(),
      IsSpecialUser: this.newUserIsSpecialUser
    }).subscribe({
      next: () => {
        this.resetNewUserForm();
        this.saving = false;
        this.success = 'Login account created securely and linked to the selected enterprise. Link department access separately.';
        this.selectEnterprise(enterpriseId);
      },
      error: err => {
        this.saving = false;
        this.error = this.message(err);
      }
    });
  }

  resetNewUserForm(): void {
    this.newUsername = '';
    this.newUserEmail = '';
    this.newUserPassword = '';
    this.confirmUserPassword = '';
    this.newUserMobileNumber = '';
    this.newUserIsSpecialUser = false;
    this.showNewUserPassword = false;
    this.showConfirmUserPassword = false;
    this.showNewUserMobileNumber = false;
    this.showUserForm = false;
  }

  toggleEnterpriseUser(user: AdminUser): void {
    if (!this.selectedEnterpriseId) return;
    const enterpriseId = this.selectedEnterpriseId;
    const newLinkedState = !user.IsLinked;

    this.api.setEnterpriseUser(enterpriseId, user.LoginAccountID, newLinkedState).subscribe({
      next: () => {
        user.IsLinked = newLinkedState;
        this.success = newLinkedState ? 'User linked to enterprise.' : 'User unlinked from enterprise and its departments.';
        // Refresh both lists because enterprise unlink also deactivates department assignments.
        this.selectEnterprise(enterpriseId);
      },
      error: err => this.error = this.message(err)
    });
  }

  toggleDepartmentUser(user: AdminUser): void {
    if (!this.selectedDepartmentId) return;
    const departmentId = this.selectedDepartmentId;
    const newLinkedState = !user.IsLinked;

    this.api.setDepartmentUser(departmentId, user.LoginAccountID, newLinkedState).subscribe({
      next: () => {
        user.IsLinked = newLinkedState;
        this.success = newLinkedState ? 'User linked to department.' : 'User unlinked from department.';
        this.selectDepartment(departmentId);
      },
      error: err => this.error = this.message(err)
    });
  }

  clearSelection(): void {
    this.selectedEnterpriseId = null;
    this.selectedDepartmentId = null;
    this.departments = [];
    this.enterpriseUsers = [];
    this.departmentUsers = [];
  }

  get selectedEnterpriseName(): string {
    return this.enterprises.find(e => Number(e.EnterPriseID) === this.selectedEnterpriseId)?.EnterpriseName || '';
  }

  get filteredEnterpriseUsers(): AdminUser[] {
    const q = this.userFilter.trim().toLowerCase();
    return !q ? this.enterpriseUsers : this.enterpriseUsers.filter(u =>
      (u.Username || '').toLowerCase().includes(q) || (u.EmailAddress || '').toLowerCase().includes(q) || (u.MobileNumber || '').toLowerCase().includes(q));
  }

  get filteredDepartmentUsers(): AdminUser[] {
    const q = this.userFilter.trim().toLowerCase();
    return !q ? this.departmentUsers : this.departmentUsers.filter(u =>
      (u.Username || '').toLowerCase().includes(q) || (u.EmailAddress || '').toLowerCase().includes(q) || (u.MobileNumber || '').toLowerCase().includes(q));
  }

  private message(err: any): string {
    return err?.error?.message || err?.error?.title ||
      (typeof err?.error === 'string' ? err.error : '') ||
      err?.message || `HTTP ${err?.status || 'error'}: request failed. Check the API URL, route and server logs.`;
  }
}
