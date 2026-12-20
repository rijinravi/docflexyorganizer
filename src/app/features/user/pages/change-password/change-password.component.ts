import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../services/auth.service';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <main class="password-page">
      <section class="password-card">
        <div class="card-icon"><i class="pi pi-shield"></i></div>
        <div class="eyebrow">ACCOUNT SECURITY</div>
        <h1>Change password</h1>
        <p class="intro">Choose a strong password to keep your DocFlexly account secure.</p>

        <div *ngIf="success" class="feedback success" role="status"><i class="pi pi-check-circle"></i>{{ success }}</div>
        <div *ngIf="error" class="feedback error" role="alert"><i class="pi pi-exclamation-circle"></i>{{ error }}</div>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label for="currentPassword">Current password</label>
          <div class="password-input">
            <input id="currentPassword" [type]="showCurrent ? 'text' : 'password'" formControlName="currentPassword" autocomplete="current-password" placeholder="Enter current password">
            <button type="button" (click)="showCurrent = !showCurrent" [attr.aria-label]="showCurrent ? 'Hide current password' : 'Show current password'"><i class="pi" [ngClass]="showCurrent ? 'pi-eye-slash' : 'pi-eye'"></i></button>
          </div>

          <label for="newPassword">New password</label>
          <div class="password-input">
            <input id="newPassword" [type]="showNew ? 'text' : 'password'" formControlName="newPassword" autocomplete="new-password" placeholder="At least 10 characters">
            <button type="button" (click)="showNew = !showNew" [attr.aria-label]="showNew ? 'Hide new password' : 'Show new password'"><i class="pi" [ngClass]="showNew ? 'pi-eye-slash' : 'pi-eye'"></i></button>
          </div>
          <small class="field-hint">Use at least 10 characters. Avoid reusing an old password.</small>

          <label for="confirmPassword">Confirm new password</label>
          <div class="password-input">
            <input id="confirmPassword" [type]="showConfirm ? 'text' : 'password'" formControlName="confirmPassword" autocomplete="new-password" placeholder="Enter new password again">
            <button type="button" (click)="showConfirm = !showConfirm" [attr.aria-label]="showConfirm ? 'Hide confirmation' : 'Show confirmation'"><i class="pi" [ngClass]="showConfirm ? 'pi-eye-slash' : 'pi-eye'"></i></button>
          </div>
          <small class="field-error" *ngIf="form.controls.confirmPassword.value && form.controls.newPassword.value !== form.controls.confirmPassword.value">The passwords do not match.</small>

          <div class="password-guidance"><i class="pi pi-info-circle"></i><span>Your password is updated securely using your existing DocFlexly account service.</span></div>
          <div class="actions">
            <a [routerLink]="returnRoute" class="cancel-btn">Cancel</a>
            <button type="submit" class="save-btn" [disabled]="busy || form.invalid || form.controls.newPassword.value !== form.controls.confirmPassword.value">
              <i class="pi" [ngClass]="busy ? 'pi-spin pi-spinner' : 'pi-lock'"></i>{{ busy ? 'Updating…' : 'Update password' }}
            </button>
          </div>
        </form>
      </section>
    </main>
  `,
  styles: [`
    :host{display:block;min-height:100%}
    .password-page{max-width:760px;margin:0 auto;padding:34px 22px 56px;color:var(--me-text-primary,#1e293b)}
    .password-card{max-width:560px;margin:0 auto;background:var(--me-surface-card,#fff);border:1px solid var(--me-surface-border,#e2e8f0);border-radius:18px;padding:30px 34px;box-shadow:0 12px 34px rgba(15,23,42,.07)}
    .card-icon{width:48px;height:48px;display:grid;place-items:center;border-radius:14px;background:var(--me-primary-light,#e5f5f5);color:var(--me-primary,#00878a);font-size:1.25rem;margin-bottom:18px}
    .eyebrow{font-size:.68rem;letter-spacing:1.5px;font-weight:750;color:var(--me-primary,#00878a)}
    h1{font-size:1.65rem;line-height:1.2;margin:7px 0;font-weight:750}
    .intro{font-size:.9rem;color:var(--me-text-secondary,#64748b);margin:0 0 24px}
    form{display:flex;flex-direction:column;gap:8px}
    label{font-size:.82rem;font-weight:650;margin-top:8px}
    .password-input{display:flex;align-items:center;border:1px solid var(--me-surface-border,#cbd5e1);border-radius:9px;background:var(--me-surface-ground,#fff);overflow:hidden}
    .password-input:focus-within{border-color:var(--me-primary,#00878a);box-shadow:0 0 0 3px rgba(0,135,138,.12)}
    .password-input input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:inherit;padding:12px 13px;font:inherit;font-size:.88rem}
    .password-input button{width:42px;height:42px;flex:0 0 42px;border:0;background:transparent;color:var(--me-text-secondary,#64748b);cursor:pointer}
    .password-input button:hover{color:var(--me-primary,#00878a)}
    .field-hint,.field-error{font-size:.74rem}.field-hint{color:var(--me-text-secondary,#64748b)}.field-error{color:#b42318}
    .password-guidance{display:flex;gap:9px;align-items:flex-start;padding:12px;border-radius:9px;background:var(--me-surface-ground,#f8fafc);color:var(--me-text-secondary,#64748b);font-size:.76rem;line-height:1.45;margin-top:12px}
    .password-guidance i{color:var(--me-primary,#00878a);margin-top:1px}
    .actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
    .cancel-btn,.save-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 17px;border-radius:9px;font-size:.84rem;font-weight:650;text-decoration:none;cursor:pointer}
    .cancel-btn{border:1px solid var(--me-surface-border,#cbd5e1);color:var(--me-text-primary,#334155);background:transparent}
    .save-btn{border:1px solid var(--me-primary,#00878a);background:var(--me-primary,#00878a);color:#fff}
    .save-btn:disabled{opacity:.55;cursor:not-allowed}
    .feedback{display:flex;gap:9px;align-items:center;padding:11px 13px;border-radius:9px;font-size:.82rem;margin:0 0 14px}
    .feedback.success{background:#ecfdf5;color:#047857}.feedback.error{background:#fef2f2;color:#b42318}
    @media(max-width:560px){.password-page{padding:22px 14px}.password-card{padding:24px 19px}.actions{flex-direction:column-reverse}.actions>*{width:100%}}
  `]
})
export class ChangePasswordComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  busy = false;
  success = '';
  error = '';
  showCurrent = false;
  showNew = false;
  showConfirm = false;
  form = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(10)]],
    confirmPassword: ['', Validators.required]
  });

  /**
   * Product Admin should return to the global subscription dashboard.
   * Customer users should return to their normal dashboard.
   */
  get returnRoute(): string {
    const user = this.auth.getCurrentUser() as any;
    const flag = user?.isSuperAdmin ?? user?.IsSuperAdmin;
    const isSuperAdmin = flag === true || flag === 1 ||
      (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
    return isSuperAdmin ? '/product-subscriptions' : '/dashboard';
  }

  submit(): void {
    this.success = '';
    this.error = '';
    if (this.form.invalid || this.form.controls.newPassword.value !== this.form.controls.confirmPassword.value) {
      this.form.markAllAsTouched();
      this.error = 'Enter all fields and make sure the new passwords match.';
      return;
    }
    if (this.form.controls.currentPassword.value === this.form.controls.newPassword.value) {
      this.error = 'Choose a new password different from your current password.';
      return;
    }
    this.busy = true;
    this.auth.changePassword(this.form.getRawValue()).subscribe({
      next: response => {
        this.busy = false;
        this.success = response?.message || 'Your password has been updated successfully.';
        this.form.reset();
      },
      error: err => {
        this.busy = false;
        this.error = err?.error?.message || 'Unable to update your password. Check your current password and try again.';
      }
    });
  }
}
