import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { CalendarModule } from 'primeng/calendar';
import { FilterItem } from '../../models/appointment.model';

@Component({
  selector: 'app-filter-panel',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CheckboxModule,
    InputTextModule,
    IconFieldModule,
    InputIconModule,
    CalendarModule,
  ],
  templateUrl: './filter-panel.component.html',
  styleUrl: './filter-panel.component.scss'
})
export class FilterPanelComponent implements OnInit {
  @Input() resources: FilterItem[] = [];
  @Input() locations: FilterItem[] = [];
  @Input() categories: FilterItem[] = [];

  @Output() resourcesChange  = new EventEmitter<FilterItem[]>();
  @Output() locationsChange  = new EventEmitter<FilterItem[]>();
  @Output() categoriesChange = new EventEmitter<FilterItem[]>();
  @Output() dateSelected     = new EventEmitter<Date>();

  resourceSearch  = '';
  locationSearch  = '';
  categorySearch  = '';
  @Input() selectedDate    = new Date();

  // ── Computed filtered lists ──────────────────────────────────────────────

  get filteredResources(): FilterItem[] {
    return this.resources.filter(r =>
      r.name.toLowerCase().includes(this.resourceSearch.toLowerCase()));
  }

  get filteredLocations(): FilterItem[] {
    return this.locations.filter(l =>
      l.name.toLowerCase().includes(this.locationSearch.toLowerCase()));
  }

  get filteredCategories(): FilterItem[] {
    return this.categories.filter(c =>
      c.name.toLowerCase().includes(this.categorySearch.toLowerCase()));
  }

  // ── Select All helpers ───────────────────────────────────────────────────

  get allResourcesSelected(): boolean {
    return this.resources.every(r => r.selected);
  }

  get allLocationsSelected(): boolean {
    return this.locations.every(l => l.selected);
  }

  get allCategoriesSelected(): boolean {
    return this.categories.every(c => c.selected);
  }

  toggleAllResources(checked: boolean) {
    this.resources.forEach(r => (r.selected = checked));
    this.resourcesChange.emit([...this.resources]);
  }

  toggleAllLocations(checked: boolean) {
    this.locations.forEach(l => (l.selected = checked));
    this.locationsChange.emit([...this.locations]);
  }

  toggleAllCategories(checked: boolean) {
    this.categories.forEach(c => (c.selected = checked));
    this.categoriesChange.emit([...this.categories]);
  }

  onItemChange(list: FilterItem[], emitter: EventEmitter<FilterItem[]>) {
    emitter.emit([...list]);
  }

  clearSearch(field: 'resource' | 'location' | 'category') {
    if (field === 'resource')  this.resourceSearch  = '';
    if (field === 'location')  this.locationSearch  = '';
    if (field === 'category')  this.categorySearch  = '';
  }

  onDateSelect(date: Date) {
    this.dateSelected.emit(date);
  }

  ngOnInit() {}
}
