import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { CalendarModule } from 'primeng/calendar';
import { TabViewModule } from 'primeng/tabview';
import { Appointment, FilterItem, SchedulerSummary } from '../../models/appointment.model';
import { AppointmentService } from '../../services/appointment.service';
import { CalendarViewComponent } from '../calendar-view/calendar-view.component';
import { WeeklyViewComponent } from '../weekly-view/weekly-view.component';
import { ResourceCardViewComponent } from '../resource-card-view/resource-card-view.component';
import { PaginatorModule } from 'primeng/paginator';

interface DropdownOption { label: string; value: string; }

@Component({
  selector: 'app-appointment-list',
  standalone: true,
  imports: [
    CommonModule, FormsModule, SelectModule, CalendarModule, TabViewModule, PaginatorModule,
    CalendarViewComponent, WeeklyViewComponent, ResourceCardViewComponent
  ],
  templateUrl: './appointment-list.component.html',
  styleUrl: './appointment-list.component.scss'
})
export class AppointmentListComponent implements OnChanges {
  @Input() appointments: Appointment[] = [];
  @Input() summary: SchedulerSummary = { scheduled: 0, open: 0, blocked: 0, Pending: 0 };
  @Input() currentDate = new Date();
  @Input() resources: FilterItem[] = [];
  @Input() locations: FilterItem[] = [];
  @Input() totalRecords: number = 0;
  @Input() externalPageNumber: number = 1;
  @Input() externalPageSize: number = 100;

  @Output() filterChange = new EventEmitter<{
    resourceId: number | string | null, locationId: number | string | null, date: Date,
    pageNumber: number, pageSize: number, sortColumn: string, sortDirection: string
  }>();

  private svc = inject(AppointmentService);

  selectedResource = 'all';

  /** Cached list of selected resources – only updated when `resources` input changes */
  selectedResourcesList: FilterItem[] = [];
  /** Cached list of selected location IDs – only updated when `locations` input changes */
  selectedLocationIds: number[] = [];
  selectedLocation = 'all';
  selectedDate = new Date();
  activeTabIndex = 0;

  pageNumber = 1;
  pageSize = 100;
  sortColumn = 'starttime';
  sortDirection = 'asc';

  /** Zero-based first-row index for the PrimeNG paginator */
  get first(): number {
    return (this.pageNumber - 1) * this.pageSize;
  }

  monthAppointments: Appointment[] = [];
  weekAppointments: Appointment[] = [];
  calendarSelectedDate = new Date();

  /** Derived from the @Input() resources – always in sync with the filter panel */
  get resourceOptions(): DropdownOption[] {
    const opts = [{ label: 'All Resources', value: 'all' }];
    if (this.selectedResource === 'multiple') opts.push({ label: 'Multiple Selected', value: 'multiple' });
    if (this.selectedResource === 'none') opts.push({ label: 'None Selected', value: 'none' });
    opts.push(...this.resources.map(r => ({ label: r.name, value: String(r.id) })));
    return opts;
  }

  /** Derived from the @Input() locations – always in sync with the filter panel */
  get locationOptions(): DropdownOption[] {
    const opts = [{ label: 'All Locations', value: 'all' }];
    if (this.selectedLocation === 'multiple') opts.push({ label: 'Multiple Selected', value: 'multiple' });
    if (this.selectedLocation === 'none') opts.push({ label: 'None Selected', value: 'none' });
    opts.push(...this.locations.map(l => ({ label: l.name, value: String(l.id) })));
    return opts;
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['currentDate'] && this.currentDate) {
      if (!this.selectedDate || this.selectedDate.getTime() !== this.currentDate.getTime()) {
        this.selectedDate = new Date(this.currentDate);
      }
      if (!this.calendarSelectedDate || this.calendarSelectedDate.getTime() !== this.currentDate.getTime()) {
        this.calendarSelectedDate = new Date(this.currentDate);
      }
    }
    if (changes['appointments']) {
      this.loadMonthData(this.currentDate);
      this.loadWeekData(this.currentDate);
    }
    if (changes['resources']) {
      const selectedRes = this.resources.filter(r => r.selected);
      // Update cached list only when input changes – prevents getter from returning
      // a new array reference on every change detection cycle (which would cause
      // ResourceCardViewComponent to rebuild cards and re-call the API continuously).
      this.selectedResourcesList = selectedRes;
      if (selectedRes.length === this.resources.length) this.selectedResource = 'all';
      else if (selectedRes.length === 1) this.selectedResource = String(selectedRes[0].id);
      else if (selectedRes.length === 0) this.selectedResource = 'none';
      else this.selectedResource = 'multiple';
    }
    if (changes['locations']) {
      const selectedLoc = this.locations.filter(l => l.selected);
      this.selectedLocationIds = selectedLoc.map(l => l.id);
      if (selectedLoc.length === this.locations.length) this.selectedLocation = 'all';
      else if (selectedLoc.length === 1) this.selectedLocation = String(selectedLoc[0].id);
      else if (selectedLoc.length === 0) this.selectedLocation = 'none';
      else this.selectedLocation = 'multiple';
    }
    // Sync local pagination state when parent resets page (e.g. after a filter/date change)
    if (changes['externalPageNumber'] && this.externalPageNumber) {
      this.pageNumber = this.externalPageNumber;
    }
    if (changes['externalPageSize'] && this.externalPageSize) {
      this.pageSize = this.externalPageSize;
    }
  }

  onFilterChange() {
    let resId: number | string | null = this.selectedResource;
    if (this.selectedResource !== 'all' && this.selectedResource !== 'multiple' && this.selectedResource !== 'none') {
      resId = Number(this.selectedResource);
    }
    let locId: number | string | null = this.selectedLocation;
    if (this.selectedLocation !== 'all' && this.selectedLocation !== 'multiple' && this.selectedLocation !== 'none') {
      locId = Number(this.selectedLocation);
    }

    // ── Immediately sync card-view state from the dropdown so cards update
    //    without waiting for the parent to push a new `resources` @Input ──────
    this.syncCardViewFromDropdown();

    this.filterChange.emit({
      resourceId: resId,
      locationId: locId,
      date: this.selectedDate,
      pageNumber: this.pageNumber,
      pageSize: this.pageSize,
      sortColumn: this.sortColumn,
      sortDirection: this.sortDirection
    });
  }

  /**
   * Derives `selectedResourcesList` and `selectedLocationIds` directly from the
   * current dropdown values so that the card view reacts immediately when the
   * user changes either dropdown – no parent round-trip required.
   */
  private syncCardViewFromDropdown(): void {
    // Resource dropdown → selectedResourcesList
    if (this.selectedResource === 'all') {
      this.selectedResourcesList = [...this.resources];
    } else if (this.selectedResource === 'none') {
      this.selectedResourcesList = [];
    } else if (this.selectedResource === 'multiple') {
      // Already managed by checkbox panel; leave as-is
    } else {
      const id = Number(this.selectedResource);
      const match = this.resources.find(r => r.id === id);
      this.selectedResourcesList = match ? [match] : [];
    }

    // Location dropdown → selectedLocationIds
    if (this.selectedLocation === 'all') {
      this.selectedLocationIds = this.locations.map(l => l.id);
    } else if (this.selectedLocation === 'none') {
      this.selectedLocationIds = [];
    } else if (this.selectedLocation !== 'multiple') {
      const id = Number(this.selectedLocation);
      this.selectedLocationIds = [id];
    }
    // 'multiple' – already managed by checkbox panel; leave selectedLocationIds as-is
  }

  onPageChange(event: any) {
    this.pageNumber = (event.page || 0) + 1;
    this.pageSize = event.rows || 100;
    this.onFilterChange();
  }

  onSort(column: string) {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }
    this.onFilterChange();
  }

  onTabChange(index: number) {
    this.activeTabIndex = index;
    if (index === 1) this.loadMonthData(this.currentDate);
    if (index === 2) this.loadWeekData(this.currentDate);
  }

  loadMonthData(anchor: Date) {
    // Rely on filteredAppointments globally instead of separate calls
    this.monthAppointments = this.filteredAppointments;
  }

  loadWeekData(anchor: Date) {
    this.weekAppointments = this.filteredAppointments;
  }

  onCalendarMonthChange(newMonthFirst: Date) {
    this.loadMonthData(newMonthFirst);
  }

  onCalendarDateSelect(date: Date) {
    this.calendarSelectedDate = date;
  }

  get filteredAppointments(): Appointment[] {
    return this.appointments;
  }


  get shouldShowCardView(): boolean {
    const count = this.selectedResourcesList.length;
    return count >= 1 && count <= 6;
  }

  get activeSummary(): SchedulerSummary {
    const appts = this.activeTabIndex === 0
      ? this.filteredAppointments
      : this.activeTabIndex === 1
        ? this.monthAppointments
        : this.weekAppointments;
    return {
      scheduled: appts.filter(a => a.type === 'scheduled').length,
      open: appts.filter(a => a.type === 'open').length,
      blocked: appts.filter(a => a.type === 'blocked').length,
      Pending: appts.filter(a => a.type === 'Pending').length,
    };
  }

  getStatusLabel(status: string | null): string {
    const map: Record<string, string> = {
      'new-patient': 'New Patient', 'followup': 'Follow-up',
      'annual-exam': 'Annual Exam', 'consultation': 'Consultation',
    };
    return status ? (map[status] ?? status) : '';
  }

  getStatusClass(status: string | null): string {
    const map: Record<string, string> = {
      'new-patient': 'badge-new', 'followup': 'badge-followup',
      'annual-exam': 'badge-annual', 'consultation': 'badge-consult',
    };
    return status ? (map[status] ?? '') : '';
  }

  getRowClass(appt: Appointment): string {
    if (appt.type === 'open') return 'row-open';
    if (appt.type === 'blocked') return 'row-blocked';
    if (appt.type === 'Pending') return 'row-pending';
    return '';
  }

  formatTime(time: string): string {
    const [hStr, mStr] = time.split(':');
    const h = parseInt(hStr, 10);
    const h12 = h % 12 || 12;
    return `${h12}:${mStr} ${h >= 12 ? 'PM' : 'AM'}`;
  }

  private getMonday(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
