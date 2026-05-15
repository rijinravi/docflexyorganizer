import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

// Load configuration from config.json
fetch('/assets/config.json')
  .then((response) => response.json())
  .then((config) => {
    window['APP_CONFIG'] = config;
    bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
  })
  .catch((err) => {
    console.error('Failed to load config.json:', err);
    // Continue bootstrap with defaults if config.json fails
    window['APP_CONFIG'] = {};
    bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
  });
