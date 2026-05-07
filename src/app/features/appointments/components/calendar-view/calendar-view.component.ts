import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Appointment, CalendarDay } from '../../models/appointment.model';

@Component({
  selector: 'app-calendar-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './calendar-view.component.html',
  styleUrl: './calendar-view.component.scss'
})
export class CalendarViewComponent implements OnChanges {
  @Input() appointments: Appointment[] = [];
  @Input() selectedDate = new Date();

  @Output() dateSelect  = new EventEmitter<Date>();
  @Output() monthChange = new EventEmitter<Date>();

  viewMonth = new Date();
  calendarDays: CalendarDay[] = [];
  weekDayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  get selectedDayAppointments(): Appointment[] {
    const dateStr = this.toDateStr(this.selectedDate);
    return this.appointments
      .filter(a => a.date === dateStr)
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  get viewMonthLabel(): string {
    return this.viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  get selectedDayLabel(): string {
    return this.selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['appointments'] || changes['selectedDate']) {
      if (changes['selectedDate']) {
        this.viewMonth = new Date(this.selectedDate.getFullYear(), this.selectedDate.getMonth(), 1);
      }
      this.buildCalendar();
    }
  }

  buildCalendar() {
    const today = new Date();
    const firstOfMonth = new Date(this.viewMonth.getFullYear(), this.viewMonth.getMonth(), 1);
    const startDay = new Date(firstOfMonth);
    startDay.setDate(startDay.getDate() - startDay.getDay()); // back to Sunday

    this.calendarDays = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDay);
      d.setDate(startDay.getDate() + i);
      const dateStr = this.toDateStr(d);
      const dayAppts = this.appointments.filter(a => a.date === dateStr);

      this.calendarDays.push({
        date: d,
        dateStr,
        isCurrentMonth: d.getMonth() === this.viewMonth.getMonth(),
        isToday: this.isSameDay(d, today),
        isSelected: this.isSameDay(d, this.selectedDate),
        slots: {
          scheduled: dayAppts.filter(a => a.type === 'scheduled').length,
          open:      dayAppts.filter(a => a.type === 'open').length,
          blocked:   dayAppts.filter(a => a.type === 'blocked').length,
          Pending:   dayAppts.filter(a => a.type === 'Pending').length,
        }
      });
    }
  }

  prevMonth() {
    this.viewMonth = new Date(this.viewMonth.getFullYear(), this.viewMonth.getMonth() - 1, 1);
    this.buildCalendar();
    this.monthChange.emit(new Date(this.viewMonth));
  }

  nextMonth() {
    this.viewMonth = new Date(this.viewMonth.getFullYear(), this.viewMonth.getMonth() + 1, 1);
    this.buildCalendar();
    this.monthChange.emit(new Date(this.viewMonth));
  }

  goToToday() {
    const today = new Date();
    this.viewMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    this.selectDay(today);
  }

  selectDay(dateOrDay: Date | CalendarDay) {
    const date = dateOrDay instanceof Date ? dateOrDay : dateOrDay.date;
    this.selectedDate = date;
    this.buildCalendar();
    this.dateSelect.emit(new Date(date));
  }

  formatTime(time: string): string {
    const [hStr, mStr] = time.split(':');
    const h = parseInt(hStr, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${mStr} ${ampm}`;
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

  private toDateStr(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private isSameDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
}
