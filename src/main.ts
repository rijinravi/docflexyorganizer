import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { registerLicense } from '@syncfusion/ej2-base';

// Registering Syncfusion license key
registerLicense('Ngo9BigBOggjHTQxAR8/V1JBaF1cXGFCf0x3RHxbf1x3ZFRHallZTnJdUiweQnxTdENiW35ccXVQTmVcUkNzVkleZg==');

bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
