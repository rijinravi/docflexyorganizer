import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../../services/auth.service';
import { ApiService } from '../../../../services/api.service';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit {
  greeting = 'Good morning';
  isLoading = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private apiService: ApiService
  ) { }

  ngOnInit() {
    this.authService.initializeAuth().catch(err =>
      console.error('[Login] Auth init error:', err)
    );
    this.setGreeting();
  }

  private setGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) this.greeting = 'Good morning';
    else if (hour < 17) this.greeting = 'Good afternoon';
    else this.greeting = 'Good evening';
  }

  async loginWithMicrosoft() {
    this.isLoading = true;
    this.errorMessage = '';

    try {
      const success = await this.authService.loginWithAzure();

      if (success) {
        let user = this.authService.getCurrentUser();
        if (!user) {
          // Give MSAL one tick to propagate user state
          await new Promise(r => setTimeout(r, 500));
          user = this.authService.getCurrentUser();
        }

        if (user) {
          try {
            const entData = await firstValueFrom(this.apiService.postShared<any[]>('User/getenterpriseswithprofiles'));
            if (entData && entData.length > 0) {
              const enterprises = entData.map((e: any) => e.enterprise);
              const selectedEnterprise = enterprises[0];
              this.authService.updateEnterprises(enterprises, selectedEnterprise, entData);
              const found = entData.find((e: any) => e.enterprise === selectedEnterprise);
              // if (found && found.profiles && found.profiles.length > 0 && found.profiles[0].tenantID) {
              //   this.authService.updateTenantId(found.profiles[0].tenantID);
              // }
            }
          } catch (err) {
            console.error('[Login] Failed to load enterprises/profiles during login:', err);
          }
          await new Promise(r => setTimeout(r, 500));
          this.router.navigate(['/appointments']);
        } else {
          this.errorMessage = 'Login succeeded but user profile could not be loaded.';
        }
      } else {
        this.errorMessage = 'Login failed. Please try again.';
      }
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : String(error);
    } finally {
      this.isLoading = false;
    }
  }
}
