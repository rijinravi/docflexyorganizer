import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../../services/auth.service';
import { User } from '../../../../core/models/user.model';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-user-info',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './user-info.component.html',
  styleUrl: './user-info.component.scss',
})
export class UserInfoComponent implements OnInit {
  private authService = inject(AuthService);
  user: User | null = null;
  ngOnInit(): void {
    this.user = this.authService.getCurrentUser();
  }

  get isSpecialUser(): boolean {
    return this.user?.isSpecialUser === true || this.user?.IsSpecialUser === true;
  }

  get isSuperAdmin(): boolean {
    const user = this.user as any;
    const flag = user?.isSuperAdmin ?? user?.IsSuperAdmin;
    return flag === true || flag === 1 ||
      (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
  }

  get displayName(): string {
    return this.user?.displayName || this.user?.username || this.user?.mail || '—';
  }

  get email(): string {
    return this.user?.mail || this.user?.userPrincipalName || this.user?.username || '—';
  }

  get enterprise(): string {
    return this.user?.selectedEnterprise || '—';
  }
}
