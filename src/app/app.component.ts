import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet, Router } from '@angular/router';
import { AuthService } from './services/auth.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  title = 'DocFlexly';
  
  private authService = inject(AuthService);
  private router = inject(Router);

  ngOnInit() {
    const theme = localStorage.getItem('theme');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    this.authService.enterpriseChanged$
      .pipe(filter(e => e !== null))
      .subscribe(() => {
        const currentUrl = this.router.url;
        if (!currentUrl.includes('enterprise-selection') && !currentUrl.includes('login') && currentUrl !== '/') {
          this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
            this.router.navigate([currentUrl]);
          });
        }
      });
  }
}
