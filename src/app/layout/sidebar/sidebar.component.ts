import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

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

  navItems: NavItem[] = [
    { label: 'Appointment Scheduler', icon: 'pi pi-calendar', route: '/appointments' },
    // { label: 'Account Information', icon: 'pi pi-user', route: '/account-info' },
  ];

  constructor(private router: Router) { }

  ngOnInit() {
    this.activeRoute = this.router.url;
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe((e: NavigationEnd) => (this.activeRoute = e.urlAfterRedirects));
  }

  isActive(route: string): boolean {
    return this.activeRoute.startsWith(route);
  }

  navigate(route: string) {
    this.router.navigate([route]);
  }

  toggleCollapsed() {
    this.collapsed = !this.collapsed;
  }
}
