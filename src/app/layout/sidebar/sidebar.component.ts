import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { DashboardService, Department } from '../../services/dashboard.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent implements OnInit {
  activeRoute = '';
  collapsed = false;
  selectedEnterprise = '';
  
  departments: Department[] = [];
  isDepartmentsExpanded = false;
  private dashboardService = inject(DashboardService);

  navItems: NavItem[] = [];

  constructor(private router: Router, private authService: AuthService) { }

  get isSpecialUser(): boolean {
    const user = this.authService.getCurrentUser() as any;
    const flag = user?.isSpecialUser ?? user?.IsSpecialUser;
    return flag === true || flag === 1 || (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
  }

  ngOnInit() {
    this.activeRoute = this.router.url;
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe((e: NavigationEnd) => (this.activeRoute = e.urlAfterRedirects));

    this.authService.enterpriseChanged$.subscribe(ent => {
      if (ent) {
        this.selectedEnterprise = ent;
      } else {
        const user = this.authService.getCurrentUser();
        this.selectedEnterprise = user?.selectedEnterprise || 'No Enterprise';
      }
      this.departments = [];
      this.isDepartmentsExpanded = false;
    });
  }

  loadDepartments() {
    if (this.collapsed) {
      this.collapsed = false;
      this.isDepartmentsExpanded = true;
    } else {
      this.isDepartmentsExpanded = !this.isDepartmentsExpanded;
    }

    if (this.isDepartmentsExpanded && this.departments.length === 0) {
      this.dashboardService.getDepartments().subscribe({
        next: (data) => {
          this.departments = data;
        },
        error: (err) => {
          console.error('[Sidebar] Failed to load departments:', err);
        }
      });
    }
  }

  isActive(route: string): boolean {
    return this.activeRoute.startsWith(route);
  }

  navigate(route: string) {
    this.router.navigate([route]);
  }

  toggleCollapsed() {
    this.collapsed = !this.collapsed;
    if (this.collapsed) {
      this.isDepartmentsExpanded = false;
    }
  }
}
