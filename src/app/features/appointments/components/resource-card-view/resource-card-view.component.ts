import {
  Component, Input, OnChanges, SimpleChanges, OnDestroy, inject, DestroyRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { PaginatorModule } from 'primeng/paginator';
import { Subject, Subscription } from 'rxjs';
import { switchMap, tap, catchError, finalize } from 'rxjs/operators';
import { Appointment, FilterItem } from '../../models/appointment.model';
import { AppointmentService } from '../../services/appointment.service';

type SortCol = 'time' | 'patient' | 'location';

interface ResourceCard {
  resource: FilterItem;
  appointments: Appointment[];
  totalRecords: number;
  loading: boolean;
  page: number;         // 0-based
  pageSize: number;
  sortColumn: SortCol;
  sortDirection: 'asc' | 'desc';
  /** Emitting here triggers a fresh API call for this card */
  reload$: Subject<void>;
  subscription: Subscription;
}

@Component({
  selector: 'app-resource-card-view',
  standalone: true,
  imports: [CommonModule, PaginatorModule],
  templateUrl: './resource-card-view.component.html',
  styleUrl: './resource-card-view.component.scss'
})
export class ResourceCardViewComponent implements OnChanges, OnDestroy {
  @Input() resources: FilterItem[] = [];
  @Input() date: Date = new Date();
  @Input() locationIds: number[] = [];

  private readonly svc = inject(AppointmentService);

  cards: ResourceCard[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    const resourcesChanged = !!changes['resources'];
    const dateOrLocationChanged = !!(changes['date'] || changes['locationIds']);

    if (resourcesChanged) {
      // Capture IDs of cards that already existed BEFORE sync so we can target
      // only them when date/location also changed in the same cycle.
      const preExistingIds = new Set(this.cards.map(c => c.resource.id));
      this.syncCards();

      if (dateOrLocationChanged) {
        // Re-fire only pre-existing cards (new cards already fire on creation
        // with the already-updated date/locationIds values).
        this.cards
          .filter(c => preExistingIds.has(c.resource.id))
          .forEach(c => { c.page = 0; c.reload$.next(); });
      }
    } else if (dateOrLocationChanged) {
      // Resource list unchanged – re-fire ALL cards
      this.cards.forEach(c => { c.page = 0; c.reload$.next(); });
    }
  }

  ngOnDestroy(): void {
    this.teardownCards();
  }

  // ─── Card lifecycle ──────────────────────────────────────────────────────

  /**
   * Smart diff: add cards only for newly-selected resources,
   * remove cards only for deselected resources.
   * Existing cards are left untouched (no extra API calls).
   */
  private syncCards(): void {
    const incomingIds = new Set(this.resources.map(r => r.id));
    const existingIds = new Set(this.cards.map(c => c.resource.id));

    // 1. Remove cards whose resource is no longer selected
    const toRemove = this.cards.filter(c => !incomingIds.has(c.resource.id));
    for (const c of toRemove) {
      c.subscription.unsubscribe();
      c.reload$.complete();
    }
    this.cards = this.cards.filter(c => incomingIds.has(c.resource.id));

    // 2. Add cards for newly-selected resources (preserve order from `resources`)
    const newCards: ResourceCard[] = [];
    for (const res of this.resources) {
      if (existingIds.has(res.id)) {
        // Already has a card – keep it as-is
        continue;
      }
      newCards.push(this.createCard(res));
    }
    this.cards = [...this.cards, ...newCards];

    // 3. Re-order cards to match the incoming resource order
    const orderMap = new Map(this.resources.map((r, i) => [r.id, i]));
    this.cards.sort((a, b) => (orderMap.get(a.resource.id) ?? 0) - (orderMap.get(b.resource.id) ?? 0));
  }

  private createCard(res: FilterItem): ResourceCard {
    const reload$ = new Subject<void>();

    const card: ResourceCard = {
      resource: res,
      appointments: [],
      totalRecords: 0,
      loading: false,
      page: 0,
      pageSize: 5,
      sortColumn: 'time',
      sortDirection: 'asc',
      reload$,
      subscription: Subscription.EMPTY,
    };

    card.subscription = reload$.pipe(
      tap(() => { card.loading = true; card.appointments = []; }),
      switchMap(() =>
        this.svc.getDailyAppointments(this.date, {
          resourceIds: [res.id],
          locationIds: this.locationIds.length ? this.locationIds : [],
          pageNumber: card.page + 1,
          pageSize: card.pageSize,
          sortColumn: this.toApiSortCol(card.sortColumn),
          sortDirection: card.sortDirection,
        }).pipe(
          catchError(() => [
            {
              appointments: [] as Appointment[],
              summary: { scheduled: 0, open: 0, blocked: 0, Pending: 0 },
              totalRecords: 0,
            }
          ]),
          finalize(() => { card.loading = false; })
        )
      )
    ).subscribe(resp => {
      card.appointments = resp.appointments;
      card.totalRecords = resp.totalRecords ?? resp.appointments.length;
      card.loading = false;
    });

    // Fire initial load for this card only
    reload$.next();
    return card;
  }

  private teardownCards(): void {
    for (const c of this.cards) {
      c.subscription.unsubscribe();
      c.reload$.complete();
    }
    this.cards = [];
  }

  // ─── Sort ─────────────────────────────────────────────────────────────────

  onSort(card: ResourceCard, col: SortCol): void {
    if (card.sortColumn === col) {
      card.sortDirection = card.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      card.sortColumn = col;
      card.sortDirection = 'asc';
    }
    card.page = 0;
    card.reload$.next();
  }

  sortIconClass(card: ResourceCard, col: SortCol): string {
    if (card.sortColumn !== col) return 'pi pi-sort-alt text-gray-300';
    return card.sortDirection === 'asc'
      ? 'pi pi-sort-up text-blue-600'
      : 'pi pi-sort-down text-blue-600';
  }

  // ─── Pagination ───────────────────────────────────────────────────────────

  onPageChange(event: any, card: ResourceCard): void {
    card.page = event.page;
    card.reload$.next();
  }

  // ─── Formatters ───────────────────────────────────────────────────────────

  formatTime(time: string): string {
    if (!time) return '';
    const [hStr, mStr] = time.split(':');
    const h = parseInt(hStr, 10);
    const h12 = h % 12 || 12;
    return `${h12}:${mStr} ${h >= 12 ? 'PM' : 'AM'}`;
  }

  getStatusClass(status: string | null): string {
    const map: Record<string, string> = {
      'new-patient': 'badge-new', 'followup': 'badge-followup',
      'annual-exam': 'badge-annual', 'consultation': 'badge-consult',
    };
    return status ? (map[status] ?? '') : '';
  }

  getStatusLabel(status: string | null): string {
    const map: Record<string, string> = {
      'new-patient': 'New Patient', 'followup': 'Follow-up',
      'annual-exam': 'Annual Exam', 'consultation': 'Consultation',
    };
    return status ? (map[status] ?? status) : '';
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private toApiSortCol(col: SortCol): string {
    const map: Record<SortCol, string> = {
      time: 'starttime',
      patient: 'patient',
      location: 'location',
    };
    return map[col];
  }
}
