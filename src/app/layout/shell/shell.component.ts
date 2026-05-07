import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { FooterComponent } from '../footer/footer.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterModule, HeaderComponent, SidebarComponent, FooterComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss'
})
export class ShellComponent {
  get userEmail(): string {
    const user = this.authService.getCurrentUser();
    return user?.mail ?? user?.userPrincipalName ?? '';
  }

  constructor(private authService: AuthService, private router: Router) {}

  async onLogout() {
    await this.authService.logout();
    this.router.navigate(['/login']);
  }
}
