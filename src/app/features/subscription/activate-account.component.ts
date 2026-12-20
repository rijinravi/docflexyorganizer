import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SubscriptionService } from '../../services/subscription.service';

@Component({
  selector: 'app-activate-account',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './activate-account.component.html',
  styleUrls: ['./activate-account.component.scss']
})
export class ActivateAccountComponent {
  form;
  token = '';
  busy = false;
  message = '';
  error = '';
  showPassword = false;
  showConfirmPassword = false;

  constructor(
    fb: FormBuilder,
    route: ActivatedRoute,
    private api: SubscriptionService
  ) {
    this.form = fb.nonNullable.group({
      password: ['', [Validators.required, Validators.minLength(10)]],
      confirm: ['', Validators.required]
    });
    this.token = route.snapshot.queryParamMap.get('token') || '';
  }

  submit(): void {
    this.error = '';
    this.message = '';

    if (!this.token) {
      this.error = 'This activation link is invalid or incomplete. Please request a new activation email.';
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error = 'Please enter a password with at least 10 characters and confirm it.';
      return;
    }

    if (this.form.controls.password.value !== this.form.controls.confirm.value) {
      this.form.controls.confirm.setErrors({ mismatch: true });
      this.error = 'The passwords do not match. Please try again.';
      return;
    }

    this.busy = true;
    this.api.activateAccount(this.token, this.form.controls.password.value).subscribe({
      next: response => {
        this.busy = false;
        this.message = response.message || 'Your account has been activated successfully.';
      },
      error: err => {
        this.busy = false;
        this.error = err.error?.message || 'We could not activate your account. Please try again or request a new activation link.';
      }
    });
  }
}
