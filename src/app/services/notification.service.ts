import { Injectable, signal } from '@angular/core';

export type ToastSeverity = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  severity: ToastSeverity;
  title: string;
  message: string;
}

/**
 * NotificationService — global toast/notification bus.
 *
 * Usage in any service or component:
 *   notificationService.success('Saved!', 'Your changes were saved.');
 *   notificationService.error('Failed', 'Unable to load data.');
 *
 * The ToastComponent listens to `toasts` signal and renders the queue.
 * Toasts auto-dismiss after `durationMs` milliseconds.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 0;
  readonly toasts = signal<Toast[]>([]);

  private readonly durationMs = 4500;

  success(title: string, message = ''): void {
    this.add('success', title, message);
  }

  error(title: string, message = ''): void {
    this.add('error', title, message);
  }

  warning(title: string, message = ''): void {
    this.add('warning', title, message);
  }

  info(title: string, message = ''): void {
    this.add('info', title, message);
  }

  dismiss(id: number): void {
    this.toasts.update(ts => ts.filter(t => t.id !== id));
  }

  private add(severity: ToastSeverity, title: string, message: string): void {
    const id = ++this.nextId;
    this.toasts.update(ts => [...ts, { id, severity, title, message }]);
    setTimeout(() => this.dismiss(id), this.durationMs);
  }
}
