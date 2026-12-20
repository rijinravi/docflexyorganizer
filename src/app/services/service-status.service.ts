import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ServiceStatus {
  apiAvailable: boolean;
  sqlAvailable: boolean;
  blobAvailable: boolean;
  message?: string | null;
  announcement?: DowntimeAnnouncement | null;
}
export interface DowntimeAnnouncement {
  id: number;
  subject: string;
  message: string;
  createdUtc: string;
  startsUtc?: string | null;
  endsUtc?: string | null;
  expiresUtc?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ServiceStatusService {
  private http = inject(HttpClient);
  private baseUrl = (environment.apiBaseUrl || '').replace(/\/+$/, '');

  getStatus(): Observable<ServiceStatus> {
    return this.http.get<ServiceStatus>(`${this.baseUrl}/api/ServiceStatus/status`);
  }

  sendAnnouncement(payload: { subject: string; message: string; startsUtc: string; endsUtc: string }): Observable<any> {
    return this.http.post(`${this.baseUrl}/api/ServiceStatus/announcement`, payload);
  }
}
