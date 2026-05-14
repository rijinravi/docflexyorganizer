import { Component, Output, EventEmitter, Input, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { OverlayPanelModule } from 'primeng/overlaypanel';
import { AccountInfoComponent } from '../../features/account/pages/account-info/account-info.component';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule, OverlayPanelModule, AccountInfoComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit {
  @Input() userEmail: string = '';
  @Output() logoutClick = new EventEmitter<void>();

  private apiService = inject(ApiService);
  private authService = inject(AuthService);

  enterprises: string[] = [];
  selectedEnterprise: string = '';

  ngOnInit() {
    if (this.userEmail) {
      this.loadEnterprises();
    }
  }

  loadEnterprises() {
    const user = this.authService.getCurrentUser();
    if (user && user.enterprises && user.enterprises.length > 0) {
      this.enterprises = user.enterprises;
      this.selectedEnterprise = user.selectedEnterprise || this.enterprises[0];
    }
  }

  onEnterpriseChange(event: any) {
    const enterprise = event.value;
    if (enterprise) {
      this.fetchAndSetProfile(enterprise);
    }
  }

  private fetchAndSetProfile(enterprise: string) {
    const user = this.authService.getCurrentUser();
    // if (user && user.enterpriseProfiles) {
    //   const found = user.enterpriseProfiles.find((e: any) => e.enterprise === enterprise);
    //   if (found && found.profiles && found.profiles.length > 0) {
    //     const profile = found.profiles[0];
    //     if (profile.tenantID) {
    //       this.authService.updateEnterprises(this.enterprises, enterprise, user.enterpriseProfiles);
    //       this.authService.updateTenantId(profile.tenantID);
    //       return;
    //     }
    //   }
    // }

    // Fallback just in case
    this.apiService.getEnterpriseProfiles(enterprise).subscribe({
      next: (profiles) => {
        if (profiles && profiles.length > 0) {
          const profile = profiles[0];
          if (profile.tenantID) {
            // Persist the new enterprise selection — this also emits enterpriseChanged$
            // so any subscribed page component can reload its own data reactively.
            this.authService.updateEnterprises(this.enterprises, enterprise);
            this.authService.updateTenantId(profile.tenantID);
          }
        }
      },
      error: (err) => console.error('Failed to get enterprise profiles', err)
    });
  }
}
