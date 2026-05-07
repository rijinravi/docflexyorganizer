import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Appointment } from '../../models/appointment.model';

interface TimeSlot { label: string; time: string; }
interface WeekDay  { date: Date; dateStr: string; name: string; num: string; isToday: boolean; }

@Component({
  selector: 'app-weekly-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './weekly-view.component.html',
  styleUrl: './weekly-view.component.scss'
})
export class WeeklyViewComponent implements OnChanges {
  @Input() appointments: Appointment[] = [];
  @Input() anchorDate = new Date();

  weekStart = new Date();
  weekDays: WeekDay[] = [];
  timeSlots: TimeSlot[] = [];
  gridMap = new Map<string, Appointment[]>();

  get weekRangeLabel(): string {
    const end = new Date(this.weekStart);
    end.setDate(end.getDate() + 6);
    const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
    return `${this.weekStart.toLocaleDateString('en-US', opts)} – ${end.toLocaleDateString('en-US', { ...opts, year: 'numeric' })}`;
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['anchorDate']) {
      this.weekStart = this.getMonday(this.anchorDate);
    }
    this.buildGrid();
  }

  buildGrid() {
    // Time slots 8:00 AM – 5:00 PM in 30-min intervals
    this.timeSlots = [];
    for (let h = 8; h < 17; h++) {
      for (const m of [0, 30]) {
        const hPad = String(h).padStart(2, '0');
        const mPad = String(m).padStart(2, '0');
        const h12 = h % 12 || 12;
        const ampm = h >= 12 ? 'PM' : 'AM';
        this.timeSlots.push({ time: `${hPad}:${mPad}`, label: `${h12}:${mPad} ${ampm}` });
      }
    }

    // Week days Mon–Sun
    const today = new Date();
    this.weekDays = [];
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    for (let i = 0; i < 7; i++) {
      const d = new Date(this.weekStart);
      d.setDate(d.getDate() + i);
      const dateStr = this.toDateStr(d);
      this.weekDays.push({
        date: d,
        dateStr,
        name: dayNames[i],
        num: `${d.getMonth() + 1}/${d.getDate()}`,
        isToday: this.isSameDay(d, today),
      });
    }

    // Build lookup map: "HH:MM|YYYY-MM-DD" → appointments[]
    this.gridMap.clear();
    for (const appt of this.appointments) {
      const key = `${appt.time}|${appt.date}`;
      const existing = this.gridMap.get(key) ?? [];
      this.gridMap.set(key, [...existing, appt]);
    }
  }

  prevWeek() {
    const d = new Date(this.weekStart);
    d.setDate(d.getDate() - 7);
    this.weekStart = d;
    this.buildGrid();
  }

  nextWeek() {
    const d = new Date(this.weekStart);
    d.setDate(d.getDate() + 7);
    this.weekStart = d;
    this.buildGrid();
  }

  goToToday() {
    this.weekStart = this.getMonday(new Date());
    this.buildGrid();
  }

  getCellAppointments(time: string, dateStr: string): Appointment[] {
    return this.gridMap.get(`${time}|${dateStr}`) ?? [];
  }

  getApptClass(appt: Appointment): string {
    if (appt.type === 'open')    return 'appt-open';
    if (appt.type === 'blocked') return 'appt-blocked';
    if (appt.type === 'Pending') return 'appt-pending';
    const s = appt.status ?? '';
    return `appt-scheduled appt-${s}`;
  }

  getPatientLabel(appt: Appointment): string {
    if (appt.type === 'open')    return 'Open Slot';
    if (appt.type === 'blocked') return 'Blocked';
    if (appt.type === 'Pending') return `${appt.patient ?? ''} (Pending)`;
    return appt.patient ?? '';
  }

  private getMonday(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay(); // 0=Sun
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private toDateStr(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private isSameDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
}
