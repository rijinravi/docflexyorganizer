import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../../../services/api.service';
import { AuthService } from '../../../../services/auth.service';
import { UserProfile } from '../../../../core/models/user.model';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-account-info',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './account-info.component.html',
  styleUrl: './account-info.component.scss'
})
export class AccountInfoComponent implements OnInit, OnDestroy {
  profiles: UserProfile[] = [];
  enterpriseName: string = '';
  loading = true;
  error: string | null = null;
  private sub = new Subscription();

  constructor(private apiService: ApiService, private authService: AuthService) { }

  ngOnInit(): void {
    this.sub.add(
      this.authService.enterpriseChanged$.subscribe(() => {
        this.loadProfile();
      })
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  loadProfile(): void {
    this.loading = true;
    this.error = null;

    const currentUser = this.authService.getCurrentUser();
    const enterprise = currentUser?.selectedEnterprise ?? '';
    this.enterpriseName = enterprise;

    if (currentUser?.enterpriseProfiles) {
      const found = currentUser.enterpriseProfiles.find((e: any) => e.enterprise === enterprise);
      if (found && found.profiles) {
        this.profiles = found.profiles;
      } else {
        this.profiles = [];
      }
      this.loading = false;
      return;
    }

    // Fetch all enterprises and their profiles (Fallback)
    this.apiService.postShared<any[]>('User/getenterpriseswithprofiles').subscribe({
      next: (data: any[]) => {
        const found = data.find((e: any) => e.enterprise === enterprise);
        if (found && found.profiles) {
          this.profiles = found.profiles;
        } else {
          this.profiles = [];
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('[AccountInfo] Failed to load profiles:', err);
        this.error = 'Unable to load account information. Please try again.';
        this.loading = false;
      }
    });
  }
}
