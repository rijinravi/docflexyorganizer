import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, BehaviorSubject, shareReplay } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface Meeting {
  Id: number;
  EnterPriseId:Number
  Title: string;
  Description: string;
  VideoUrl: string;
  IsAvailable: boolean;
  MeetingDate: string;
}

@Injectable({
  providedIn: 'root'
})
export class LiveMeetingService {

 private http = inject(HttpClient);
 
   private cachedEnterpriseId: number | null = null;
   private cachedDepartments$?: Observable<Meeting[]>;
 
   private get baseUrl(): string {
     return (environment.apiBaseUrl || '').replace(/\/+$/, '');
  }


 getMeeting(enterpriseId: number): Observable<Meeting[]> {
      return this.http.get<Meeting[]>(`${this.baseUrl}/GetMeetings/${enterpriseId}`);
    }
}