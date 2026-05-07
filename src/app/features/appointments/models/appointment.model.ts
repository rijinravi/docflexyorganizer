// ─── Filter Models ────────────────────────────────────────────────────────

export interface FilterItem {
  id: number;
  name: string;
  selected: boolean;
}

// ─── Appointment Models ───────────────────────────────────────────────────

export type AppointmentType = 'scheduled' | 'open' | 'blocked' | 'Pending';
export type AppointmentStatus = 'new-patient' | 'followup' | 'annual-exam' | 'consultation';

export interface Appointment {
  id: number;
  date: string;          // 'YYYY-MM-DD'
  time: string;          // 'HH:MM' 24-hour format
  duration: number;      // minutes
  resourceId: number;
  resource: string;
  locationId: number;
  location: string;
  patient: string | null;
  status: AppointmentStatus | null;
  type: AppointmentType;
  marker?: string;
}

export interface AppointmentApiDto {
  appointmentStartTime: string;
  appointmentEndTime: string;
  resource: string;
  location: string;
  patient: string;
  status: string;
}

export interface AppointmentApiResponse {
  data: AppointmentApiDto[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

// ─── Calendar Day Model ───────────────────────────────────────────────────

export interface CalendarDay {
  date: Date;
  dateStr: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  slots: { scheduled: number; open: number; blocked: number, Pending: number };
}

// ─── Summary Stats ────────────────────────────────────────────────────────

export interface SchedulerSummary {
  scheduled: number;
  open: number;
  blocked: number;
  Pending: number;
}

// ─── Shared Lookup Models ─────────────────────────────────────────────────

export interface Resource {
  resourceKey: number;
  resourceName: string;
}

export interface Location {
  locationKey: number;
  locationName: string;
}

export interface Category {
  categoryKey: number;
  categoryName: string;
}

export interface SharedLookupRequest {
  tenantId: string;
  userEmail: string;
}


export interface AppointmentQueryParams {
  resourceIds?: number[];
  locationIds?: number[];
  pageNumber?: number;
  pageSize?: number;
  sortColumn?: string;
  sortDirection?: string;
}

export interface SchedulerResponse {
  appointments: Appointment[];
  summary: SchedulerSummary;
  totalRecords: number;
}

export interface AppointmentsJson {
  appointments: Appointment[];
}

export interface SchedulerLookupsJson {
  resources: Resource[];
  locations: Location[];
  categories: Category[];
}

export interface Lookups {
  resources: FilterItem[];
  locations: FilterItem[];
  categories: FilterItem[];
}

export interface AppointmentTrigger {
  date: Date;
  params: AppointmentQueryParams;
}
