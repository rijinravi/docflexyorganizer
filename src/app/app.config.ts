import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeng/themes/aura';
import { definePreset } from '@primeuix/styled';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { lookupBodyInterceptor } from './core/interceptors/lookup-body.interceptor';

// Custom MedEvolve theme — Aura preset with teal primary
const MedEvolveTheme = definePreset(Aura, {
  semantic: {
    primary: {
      50:  '{teal.50}',
      100: '{teal.100}',
      200: '{teal.200}',
      300: '{teal.300}',
      400: '{teal.400}',
      500: '#00878a',
      600: '#006e71',
      700: '#005a5c',
      800: '#004547',
      900: '#003032',
      950: '#001a1b',
    }
  }
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })),
    provideHttpClient(withInterceptors([authInterceptor, lookupBodyInterceptor])),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: {
        preset: MedEvolveTheme,
        options: { darkModeSelector: '.dark' }
      },
      overlayOptions: {
        appendTo: 'body'
      }
    })
  ]
};
