import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of } from 'rxjs';
import {
  Appointment, SchedulerSummary,
  Resource, Location, Category, AppointmentQueryParams, SchedulerResponse, AppointmentsJson, AppointmentApiDto, AppointmentApiResponse
} from '../models/appointment.model';
import { ApiService } from '../../../services/api.service';





@Injectable({ providedIn: 'root' })
export class AppointmentService {
  private http = inject(HttpClient);
  private apiService = inject(ApiService);

  // ── Scheduler (API) ─────────────────────────────────────────────

  getDailyAppointments(date: Date, params?: AppointmentQueryParams): Observable<SchedulerResponse> {
    const dateStr = this.toDateStr(date);
    const body = {
      appointmentDate: dateStr,
      resourceKeys: params?.resourceIds || [],
      locationKeys: params?.locationIds || [],
      pageNumber: params?.pageNumber || 1,
      pageSize: params?.pageSize || 100,
      sortColumn: params?.sortColumn || 'starttime',
      sortDirection: params?.sortDirection || 'asc'
    };

    return this.apiService.postShared<AppointmentApiResponse>('Appointments/AppointmentsList', body).pipe(
      map(apiData => {

        const dtoList = apiData?.data || [];
        const appointments: Appointment[] = dtoList.map((dto, index) => {
          const startTime = new Date(dto.appointmentStartTime);
          const endTime = new Date(dto.appointmentEndTime);
          const duration = (endTime.getTime() - startTime.getTime()) / 60000;
          const time = `${String(startTime.getHours()).padStart(2, '0')}:${String(startTime.getMinutes()).padStart(2, '0')}`;

          let type: 'scheduled' | 'open' | 'blocked' | 'Pending' = 'scheduled';
          if (dto.status?.toLowerCase() === 'open') type = 'open';
          else if (dto.status?.toLowerCase() === 'blocked') type = 'blocked';
          else if (dto.status?.toLowerCase() === 'pending') type = 'Pending';

          return {
            id: index + 1,
            date: dateStr,
            time: time,
            duration: duration,
            resourceId: 0,
            resource: dto.resource,
            locationId: 0,
            location: dto.location,
            patient: dto.patient,
            status: dto.status as any,
            type: type
          };
        });

        return {
          appointments: appointments,
          summary: this.buildSummary(appointments),
          totalRecords: apiData?.totalCount || 0
        };
      })
    );
  }

  getMonthAppointments(year: number, month: number): Observable<Appointment[]> {
    return of([]);
  }

  getWeekAppointments(weekStart: Date): Observable<Appointment[]> {
    return of([]);
  }

  // ── Shared Lookup APIs ─────────────────────────────────────────────────
  // TenantId & UserEmail are injected automatically by lookupBodyInterceptor.

  /** POST /Shared/resources */
  getResources(): Observable<Resource[]> {
    return this.apiService.postShared<Resource[]>('Shared/resources', {});
  }

  /** POST /Shared/locations */
  getLocations(): Observable<Location[]> {
    return this.apiService.postShared<Location[]>('Shared/locations', {});
  }

  /** POST /Shared/categories */
  getCategories(): Observable<Category[]> {
    return this.apiService.postShared<Category[]>('Shared/categories', {});
  }

  // ── Private helpers ────────────────────────────────────────────────────

  private applyFilters(appointments: Appointment[], params?: AppointmentQueryParams): Appointment[] {
    if (!params) return appointments;
    return appointments.filter(a => {
      if (params.resourceIds?.length && !params.resourceIds.includes(a.resourceId)) return false;
      if (params.locationIds?.length && !params.locationIds.includes(a.locationId)) return false;
      return true;
    });
  }

  private buildSummary(appointments: Appointment[]): SchedulerSummary {
    return {
      scheduled: appointments.filter(a => a.type === 'scheduled').length,
      open: appointments.filter(a => a.type === 'open').length,
      blocked: appointments.filter(a => a.type === 'blocked').length,
      Pending: appointments.filter(a => a.type === 'Pending').length,
    };
  }

  toDateStr(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
