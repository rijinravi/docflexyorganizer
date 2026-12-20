import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Router, ActivatedRoute } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../../services/auth.service';
import { ServiceStatusService, ServiceStatus } from '../../../../services/service-status.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit {
  greeting = 'Good morning';
  isLoading = false;
  errorMessage = '';
  enterprisePending = false;
  enterprisePendingMessage = '';
  loginForm: FormGroup;
  showPassword = false;
  serviceStatus: ServiceStatus | null = null;
  statusCheckFailed = false;
  private serviceStatusService = inject(ServiceStatusService);

  // Only show the status banner when the API supplies meaningful text. Some
  // healthy-status responses may contain an empty message or an empty
  // announcement object; treating those as truthy objects caused a blank banner.
  get serviceStatusMessage(): string {
    return (this.serviceStatus?.message || '').trim();
  }

  get announcementSubject(): string {
    return (this.serviceStatus?.announcement?.subject || '').trim();
  }

  get announcementMessage(): string {
    return (this.serviceStatus?.announcement?.message || '').trim();
  }

  get hasServiceNotice(): boolean {
    return !!(this.serviceStatusMessage || this.announcementSubject || this.announcementMessage);
  }

  private route = inject(ActivatedRoute);

  constructor(
    private authService: AuthService,
    private router: Router,
    private fb: FormBuilder
  ) {
    this.loginForm = this.fb.group({
      username: ['', Validators.required],
      password: ['', Validators.required]
    });
  }

  ngOnInit() {
    this.authService.initializeAuth().then(() => {
      if (this.authService.isAuthenticated()) {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const user = this.authService.getCurrentUser();
        if (returnUrl && returnUrl !== '/login') {
          this.router.navigateByUrl(returnUrl);
        } else if (user?.selectedEnterprise) {
          this.router.navigate(['/dashboard']);
        } else {
          this.router.navigate(['/enterprise-selection']);
        }
      }
    }).catch(err =>
      console.error('[Login] Auth init error:', err)
    );
    this.setGreeting();
    // One lightweight status request when the login page opens; no polling.
    this.serviceStatusService.getStatus().subscribe({
      next: status => { this.serviceStatus = status || null; this.statusCheckFailed = false; },
      error: () => { this.statusCheckFailed = true; }
    });
  }

  private setGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) this.greeting = 'Good morning';
    else if (hour < 17) this.greeting = 'Good afternoon';
    else this.greeting = 'Good evening';
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  login() {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.enterprisePending = false;
    this.enterprisePendingMessage = '';

    const credentials = this.loginForm.value;

    this.authService.login(credentials).subscribe({
      next: (res) => {
        this.isLoading = false;
        // A new login must select an organization for this session.
        localStorage.removeItem('SelectedEnterpriseId');
        localStorage.removeItem('SelectedEnterpriseName');
        // Redirect to enterprise selection
        this.router.navigate(['/enterprise-selection']);
      },
      error: (err) => {
        this.isLoading = false;
        const apiError = err?.error;
        if (apiError?.code === 'enterprise_pending') {
          this.enterprisePending = true;
          this.enterprisePendingMessage = apiError.message ||
            'Your enterprise registration is awaiting administrator approval. We will notify you by email when it has been reviewed.';
          this.errorMessage = '';
        } else {
          this.enterprisePending = false;
          this.enterprisePendingMessage = '';
          this.errorMessage = apiError?.message ||
            'Login failed. Please check your credentials and try again.';
        }
        console.error('[Login] error:', err);
      }
    });
  }
}
