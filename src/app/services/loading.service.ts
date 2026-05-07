import { Injectable, signal, computed } from '@angular/core';

/**
 * LoadingService — tracks in-flight HTTP requests to drive a global spinner.
 *
 * The LoadingInterceptor increments/decrements the counter.
 * Components read `isLoading` signal to show/hide the spinner.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly activeRequests = signal(0);

  /** True while at least one HTTP request is in-flight. */
  readonly isLoading = computed(() => this.activeRequests() > 0);

  show(): void {
    this.activeRequests.update(n => n + 1);
  }

  hide(): void {
    this.activeRequests.update(n => Math.max(0, n - 1));
  }
}
