import { Component, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { HeaderComponent } from '../header/header.component';
import { FooterComponent } from '../footer/footer.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterModule, HeaderComponent, FooterComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss'
})
export class ShellComponent implements OnInit {
  ngOnInit(): void {
    const user = this.authService.getCurrentUser() as any;
    const isProductAdmin = user?.isSuperAdmin === true || user?.isSuperAdmin === 1 || user?.IsSuperAdmin === true || user?.IsSuperAdmin === 1;
    if (isProductAdmin && (this.router.url === '/' || this.router.url === '/dashboard' || this.router.url === '/enterprise-selection')) {
      this.router.navigate(['/product-subscriptions'], { replaceUrl: true });
    }
  }

  get userEmail(): string {
    const user = this.authService.getCurrentUser();
    return user?.mail ?? user?.userPrincipalName ?? user?.username ?? '';
  }

  constructor(private authService: AuthService, private router: Router) {}

  async onLogout() {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }
}
