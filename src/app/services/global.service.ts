import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class GlobalService {
  currentEnv: number = environment.production ? 1 : 0;

  microServiceUrl(): string {
    return environment.apiBaseUrl;
  }
}
