import { Component, OnInit, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  BehaviorSubject, Subject, forkJoin, of, Observable
} from 'rxjs';
import {
  catchError, distinctUntilChanged, finalize,
  map, switchMap, tap
} from 'rxjs/operators';
import { ButtonModule } from 'primeng/button';
import { FilterPanelComponent } from '../../components/filter-panel/filter-panel.component';
import { AppointmentListComponent } from '../../components/appointment-list/appointment-list.component';
import {
  FilterItem, Appointment, SchedulerSummary, SchedulerLookupsJson, Lookups, AppointmentTrigger
} from '../../models/appointment.model';
import { AppointmentService } from '../../services/appointment.service';


@Component({
  selector: 'app-scheduler',
  standalone: true,
  imports: [CommonModule, ButtonModule, FilterPanelComponent, AppointmentListComponent],
  templateUrl: './scheduler.component.html',
  styleUrl: './scheduler.component.scss',
})
export class SchedulerComponent implements OnInit {
  private readonly svc = inject(AppointmentService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);



  // ── State ──────────────────────────────────────────────────────────────────

  resources: FilterItem[] = [];
  locations: FilterItem[] = [];
  categories: FilterItem[] = [];

  appointments: Appointment[] = [];
  summary: SchedulerSummary = { scheduled: 0, open: 0, blocked: 0, Pending: 0 };
  totalRecords = 0;
  currentDate = new Date();
  loading = false;
  lookupsReady = false;

  pageNumber = 1;
  pageSize = 100;
  sortColumn = 'starttime';
  sortDirection = 'asc';

  // ── Streams ────────────────────────────────────────────────────────────────

  /**
   * Emitting here triggers an appointment reload.
   * switchMap cancels any prior in-flight request automatically.
   */
  private readonly reload$ = new Subject<AppointmentTrigger>();

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.wireAppointmentStream();
    this.loadLookups();
  }

  // ── Lookup pipeline ────────────────────────────────────────────────────────

  /**
   * Fires all three lookup APIs in parallel (forkJoin).
   * If ANY fails, the entire forkJoin errors and catchError
   * transparently falls back to the local JSON asset.
   * A single subscribe() at the end sets component state.
   */
  loadLookups(): void {
    this.lookupsReady = false;

    this.buildLookups$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: lookups => {
          this.resources = lookups.resources;
          this.locations = lookups.locations;
          this.categories = lookups.categories;
          this.lookupsReady = true;
          this.triggerReload();          // appointments load only after lookups are ready
        },
        error: err => {
          console.error('Scheduler: failed to load lookups AND fallback.', err);
          this.lookupsReady = true;      // render empty state instead of spinning forever
        },
      });
  }

  /**
   * Returns an Observable<Lookups> that:
   *   1. Tries all three APIs in parallel.
   *   2. Maps the raw API models to FilterItem arrays.
   *   3. Falls back to the local JSON on ANY error.
   */
  private buildLookups$(): Observable<Lookups> {
    const api$ = forkJoin({
      resources: this.svc.getResources(),
      locations: this.svc.getLocations(),
      categories: this.svc.getCategories(),
    }).pipe(
      map(({ resources, locations, categories }): Lookups => ({
        resources: SchedulerComponent.toFilterItems(resources, 'resourceKey', 'resourceName'),
        locations: SchedulerComponent.toFilterItems(locations, 'locationKey', 'locationName'),
        categories: SchedulerComponent.toFilterItems(categories, 'categoryKey', 'categoryName'),
      })),
      tap(() => console.log('Scheduler: lookups loaded from API.')),
      catchError(err => {
        console.warn('Scheduler: API lookup failed.', err);
        return of({ resources: [], locations: [], categories: [] });
      })
    );

    return api$;
  }



  // ── Appointment pipeline ───────────────────────────────────────────────────

  /**
   * Wires the reload$ Subject through switchMap so that rapid triggers
   * (quick date navigation, filter changes) automatically cancel stale requests.
   * takeUntilDestroyed handles teardown — no manual unsubscribe needed.
   */
  private wireAppointmentStream(): void {
    this.reload$
      .pipe(
        distinctUntilChanged(
          (a, b) =>
            a.date.toDateString() === b.date.toDateString() &&
            JSON.stringify(a.params) === JSON.stringify(b.params)
        ),
        tap(() => (this.loading = true)),
        switchMap(({ date, params }) =>
          this.svc.getDailyAppointments(date, params).pipe(
            catchError(() => of({ appointments: [] as Appointment[], summary: { scheduled: 0, open: 0, blocked: 0, Pending: 0 }, totalRecords: 0 })),
            finalize(() => (this.loading = false))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(resp => {
        this.appointments = resp.appointments;
        this.summary = resp.summary;
        this.totalRecords = resp.totalRecords ?? 0;
      });
  }

  /** Push a new trigger into the reload stream. */
  private triggerReload(): void {
    this.reload$.next({
      date: this.currentDate,
      params: {
        resourceIds: SchedulerComponent.selectedIds(this.resources),
        locationIds: SchedulerComponent.selectedIds(this.locations),
        pageNumber: this.pageNumber,
        pageSize: this.pageSize,
        sortColumn: this.sortColumn,
        sortDirection: this.sortDirection
      },
    });
  }

  // ── Event handlers ─────────────────────────────────────────────────────────

  onDateSelected(date: Date): void {
    this.currentDate = date || new Date();
    this.pageNumber = 1;
    this.triggerReload();
  }

  onResourcesChange(resources: FilterItem[]): void {
    this.resources = resources;
    this.pageNumber = 1;
    this.triggerReload();
  }

  onLocationsChange(locations: FilterItem[]): void {
    this.locations = locations;
    this.pageNumber = 1;
    this.triggerReload();
  }

  onCategoriesChange(categories: FilterItem[]): void {
    this.categories = categories;
    // categories are a display-only filter client-side; no appointment reload needed
  }

  onListFilterChange(event: {
    resourceId: number | string | null, locationId: number | string | null, date: Date,
    pageNumber: number, pageSize: number, sortColumn: string, sortDirection: string
  }): void {
    const isPageOrSortChange =
      event.pageNumber !== this.pageNumber ||
      event.pageSize !== this.pageSize ||
      event.sortColumn !== this.sortColumn ||
      event.sortDirection !== this.sortDirection;

    this.currentDate = event.date || new Date();
    this.pageNumber = event.pageNumber;
    this.pageSize = event.pageSize;
    this.sortColumn = event.sortColumn;
    this.sortDirection = event.sortDirection;

    // Only reset to page 1 when it's a filter change (not pagination/sort itself)
    if (!isPageOrSortChange) {
      this.pageNumber = 1;
    }

    if (event.resourceId === 'all') {
      this.resources.forEach(r => r.selected = true);
    } else if (event.resourceId === 'none') {
      this.resources.forEach(r => r.selected = false);
    } else if (event.resourceId !== 'multiple' && event.resourceId !== null) {
      this.resources.forEach(r => r.selected = (r.id === event.resourceId));
    }

    if (event.locationId === 'all') {
      this.locations.forEach(l => l.selected = true);
    } else if (event.locationId === 'none') {
      this.locations.forEach(l => l.selected = false);
    } else if (event.locationId !== 'multiple' && event.locationId !== null) {
      this.locations.forEach(l => l.selected = (l.id === event.locationId));
    }

    this.triggerReload();
  }

  goToPrevious(): void {
    const d = new Date(this.currentDate);
    d.setDate(d.getDate() - 1);
    this.currentDate = d;
    this.triggerReload();
  }

  goToToday(): void {
    this.currentDate = new Date();
    this.triggerReload();
  }

  goToNext(): void {
    const d = new Date(this.currentDate);
    d.setDate(d.getDate() + 1);
    this.currentDate = d;
    this.triggerReload();
  }

  refresh(): void {
    this.loadLookups();
  }

  // ── Template helpers ───────────────────────────────────────────────────────

  get dateLabel(): string {
    if (!this.currentDate) return '';
    return this.currentDate.toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    });
  }

  // ── Private static helpers ─────────────────────────────────────────────────
  // Angular 19+ convention: pure, stateless utilities live as private static
  // methods — properly encapsulated, no module-level scope pollution,
  // and trivially testable by calling SchedulerComponent.method() directly.

  /**
   * Maps a typed array of API lookup records to the uniform FilterItem shape.
   * Generic over any record so it works for Resource, Location, and Category.
   */
  private static toFilterItems<T extends Record<string, any>>(
    items: T[],
    keyProp: keyof T,
    nameProp: keyof T
  ): FilterItem[] {
    return items.map(i => ({
      id: Number(i[keyProp]),
      name: String(i[nameProp]),
      selected: true,
    }));
  }

  /**
   * Converts the raw fallback JSON shape into the Lookups interface
   * by delegating to toFilterItems for each collection.
   */
  private static lookupsFromJson(data: SchedulerLookupsJson): Lookups {
    return {
      resources: SchedulerComponent.toFilterItems(data.resources, 'resourceKey', 'resourceName'),
      locations: SchedulerComponent.toFilterItems(data.locations, 'locationKey', 'locationName'),
      categories: SchedulerComponent.toFilterItems(data.categories, 'categoryKey', 'categoryName'),
    };
  }

  /**
   * Extracts the numeric IDs of all currently-selected FilterItems.
   * Used to build the appointment query params before each reload.
   */
  private static selectedIds(items: FilterItem[]): number[] {
    return items.filter(i => i.selected).map(i => i.id);
  }
}
