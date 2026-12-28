import { Component, Output, EventEmitter, Input, OnInit, OnDestroy, NgZone, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DropdownModule } from 'primeng/dropdown';
import { OverlayPanelModule } from 'primeng/overlaypanel';
import { DialogModule } from 'primeng/dialog';
import { MultiSelectModule } from 'primeng/multiselect';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextarea } from 'primeng/inputtextarea';
import { ButtonModule } from 'primeng/button';
import { UserInfoComponent } from '../../features/user/components/user-info/user-info.component';
import { AuthService } from '../../services/auth.service';
import { SubscriptionService } from '../../services/subscription.service';
import { ServiceStatusService } from '../../services/service-status.service';
import { DashboardService, Department } from '../../services/dashboard.service';
import { Router, RouterModule, NavigationStart } from '@angular/router';
import { Subscription, filter } from 'rxjs';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule, DropdownModule, OverlayPanelModule, DialogModule, MultiSelectModule, InputTextModule, InputTextarea, ButtonModule, UserInfoComponent, RouterModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit {
  @Input() userEmail: string = '';
  @Output() logoutClick = new EventEmitter<void>();

  private authService = inject(AuthService);
  private dashboardService = inject(DashboardService);
  private subscriptionService = inject(SubscriptionService);
  private serviceStatusService = inject(ServiceStatusService);
  private router = inject(Router);
  private ngZone = inject(NgZone);

  displaySearchDialog = false;
  searchQuery = '';
  private isVoiceSearchQuery = false;
  activeSearchQuery = '';

  // Browser speech recognition state for Global Search.
  isListening = false;
  voiceError = '';
  private speechRecognition: any = null;
  
  departmentOptions: Department[] = [];
  selectedDepartments: number[] = [];

  liveMeeting: any = null;

  selectedEnterpriseId: string | null = null;
  isTeamOwner = false;

  searchTypeOptions = [
    { label: 'File Title', value: 'fileTitle' },
    { label: 'Notes', value: 'fileNotes' }
    // Document-content search can be enabled separately when required.
  ];
  selectedSearchTypes: string[] = ['fileTitle'];

  dateFilterOptions = [
    { label: '1 Week', value: '1 week' },
    { label: '1 Month', value: '1 month' },
    { label: '90 Days', value: '90 days' }
  ];
  selectedDateFilter = '90 days';

  private subs = new Subscription();

  enterprises: string[] = [];
  selectedEnterprise: string = '';

  isDarkTheme = false;
  showDowntimeAlertDialog = false;
  downtimeSubject = 'DocFlexly service update';
  downtimeMessage = 'DocFlexly will be temporarily unavailable during the scheduled maintenance window. We apologize for the inconvenience.';
  downtimeStartLocal = '';
  downtimeEndLocal = '';
  isSendingDowntimeAlert = false;
  downtimeAlertError = '';
  downtimeAlertSuccess = '';

  ngOnInit() {
    // Global search is a dashboard-only mode. Moving to any other screen
    // clears the filter and removes the active-search close (X) control.
    this.subs.add(
      this.router.events.pipe(
        filter((event): event is NavigationStart => event instanceof NavigationStart)
      ).subscribe(event => {
        const destination = (event.url || '').split('?')[0].split('#')[0];
        if (destination !== '/dashboard') {
          this.resetGlobalSearchState();
        }
      })
    );

    this.loadEnterprises();

     this.syncEnterpriseSelection();
    this.refreshTeamOwnerAccess();

    const theme = localStorage.getItem('theme');
    this.isDarkTheme = theme === 'dark';
    this.applyTheme(this.isDarkTheme);

    this.loadDepartmentsForSearch();

    this.subs.add(
      this.authService.enterpriseChanged$.subscribe(ent => {
        if (ent) {
          this.syncEnterpriseSelection();
          this.selectedEnterprise = ent;
          this.loadDepartmentsForSearch();
          this.refreshTeamOwnerAccess();
        }
      })
    );
  }

  get hasSelectedEnterprise(): boolean {
    return !!(this.selectedEnterpriseId && Number(this.selectedEnterpriseId) > 0);
  }

  private syncEnterpriseSelection(): void {
    const user = this.authService.getCurrentUser() as any;
    this.selectedEnterpriseId = localStorage.getItem('SelectedEnterpriseId') ||
      (user?.selectedEnterpriseId ? String(user.selectedEnterpriseId) : null);
    this.selectedEnterprise = localStorage.getItem('SelectedEnterpriseName') ||
      user?.selectedEnterprise || '';
  }

  get isViewAsSession(): boolean {
    return this.authService.isViewAsSession();
  }

  returnToMyAccount(): void {
    if (!this.authService.returnFromViewAs()) {
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }
    window.location.assign('/manage-team');
  }

  openDowntimeAlert(overlay?: any): void {
    if (!this.isSuperAdmin) return;
    if (overlay && typeof overlay.hide === 'function') overlay.hide();
    this.downtimeAlertError = '';
    this.downtimeAlertSuccess = '';
    this.showDowntimeAlertDialog = true;
  }

  sendDowntimeAlert(): void {
    if (!this.isSuperAdmin || this.isSendingDowntimeAlert) return;
    const subject = this.downtimeSubject.trim();
    const message = this.downtimeMessage.trim();
    if (!subject || !message) {
      this.downtimeAlertError = 'Enter both a subject and a message.';
      return;
    }
    this.isSendingDowntimeAlert = true;
    this.downtimeAlertError = '';
    this.downtimeAlertSuccess = '';
    if (!this.downtimeStartLocal || !this.downtimeEndLocal) {
      this.downtimeAlertError = 'Select both the downtime start and end date/time.';
      return;
    }
    const start = new Date(this.downtimeStartLocal);
    const end = new Date(this.downtimeEndLocal);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      this.downtimeAlertError = 'The end date/time must be later than the start date/time.';
      return;
    }
    const payload: any = { subject, message, startsUtc: start.toISOString(), endsUtc: end.toISOString() };
    this.serviceStatusService.sendAnnouncement(payload).subscribe({
      next: (result: any) => {
        this.isSendingDowntimeAlert = false;
        this.downtimeAlertSuccess =
          `Announcement published. Emails sent: ${result?.emailsSent ?? 0}; failed: ${result?.emailsFailed ?? 0}.`;
        this.downtimeMessage = 'DocFlexly will be temporarily unavailable during the scheduled maintenance window. We apologize for the inconvenience.';
      },
      error: (err) => {
        this.isSendingDowntimeAlert = false;
        this.downtimeAlertError = err?.error?.message || 'Unable to publish the downtime alert.';
      }
    });
  }

  openMySubscription(overlay?: any): void {
    if (overlay && typeof overlay.hide === 'function') overlay.hide();
    this.router.navigate(['/my-subscription']);
  }

  private refreshTeamOwnerAccess(): void {
    this.isTeamOwner = false;
    const enterpriseId = Number(this.selectedEnterpriseId || 0);
    if (!enterpriseId || this.isSuperAdmin) return;
    this.subs.add(this.subscriptionService.getTeam(enterpriseId).subscribe({
      next: () => { if (Number(this.selectedEnterpriseId || 0) === enterpriseId) this.isTeamOwner = true; },
      error: () => { if (Number(this.selectedEnterpriseId || 0) === enterpriseId) this.isTeamOwner = false; }
    }));
  }

  // Folder navigation opens the selected enterprise's department listing.
  // The selected enterprise remains in AuthService/local storage.
  openDepartments(): void {
    // The folder button can be clicked while already on /dashboard, so a
    // Router event alone would not clear an active global-search filter.
    this.resetGlobalSearchState();
    this.router.navigate(['/dashboard']);
  }

  /** Clear global-search mode whenever the user navigates away from results. */
  private resetGlobalSearchState(): void {
    this.stopVoiceSearch();
    this.searchQuery = '';
    this.activeSearchQuery = '';
    this.displaySearchDialog = false;
    this.dashboardService.globalSearchTrigger$.next(null);
  }

  openAuditLog(): void { this.router.navigate(['/audit-log']); }

  get isAuditLogActive(): boolean { return this.router.url.startsWith('/audit-log'); }

  // Department Settings is a separate customer administration screen.
  openManageTeam(): void {
    this.router.navigate(['/manage-team']);
  }

  get isManageTeamActive(): boolean {
    return this.router.url.startsWith('/manage-team');
  }

  openDepartmentSettings(): void {
    this.router.navigate(['/department-management']);
  }

  openLiveMeeting(): void {
    this.router.navigate(['/live-meeting']);
  }

  get isSuperAdmin(): boolean {
    const user = this.authService.getCurrentUser() as any;
    const flag = user?.isSuperAdmin ?? user?.IsSuperAdmin;
    return flag === true || flag === 1 || (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
  }

  // Backward-compatible alias for existing header template conditions.
  // In the two-role model, admin means Super Admin.
  get isAdminUser(): boolean {
    return this.isSuperAdmin;
  }

  openSearchAnalytics(): void {
    this.router.navigate(['/search-analytics']);
  }

  get isSearchAnalyticsActive(): boolean {
    return this.router.url.startsWith('/search-analytics');
  }

  openAdmin(): void {
    this.router.navigate(['/admin']);
  }

  openSubscriptionApprovals(): void {
    this.router.navigate(['/subscription-admin']);
  }

  openProductSubscriptions(): void {
    this.router.navigate(['/product-subscriptions']);
  }

  get isProductSubscriptionsActive(): boolean {
    return this.router.url.startsWith('/product-subscriptions');
  }

  get isSubscriptionAdminActive(): boolean {
    return this.router.url.startsWith('/subscription-admin');
  }

  get isDepartmentSettingsActive(): boolean {
    return this.router.url.startsWith('/department-management');
  }

  get isAdminActive(): boolean {
    return this.router.url.startsWith('/admin');
  }

  get isMeetingActive(): boolean {
    return this.router.url.includes('/live-meeting');
  }

  get userDisplayName(): string {
    const user = this.authService.getCurrentUser();
    return user?.displayName || user?.username || this.userEmail || '';
  }

  handleLogout(overlay?: any): void {
    if (overlay && typeof overlay.hide === 'function') {
      overlay.hide();
    }
    this.logoutClick.emit();
  }

  ngOnDestroy() {
    this.stopVoiceSearch();
    this.subs.unsubscribe();
  }

  openSearchDialog() {
    this.displaySearchDialog = true;
    if (!this.departmentOptions || this.departmentOptions.length === 0) {
      this.loadDepartmentsForSearch();
    }
  }

  loadDepartmentsForSearch() {
    const user = this.authService.getCurrentUser();
    const enterpriseId = Number(this.selectedEnterpriseId || user?.selectedEnterpriseId || 0);
    
    if (enterpriseId <= 0) {
      this.departmentOptions = [];
      this.selectedDepartments = [];
      return;
    }
    const obs$ = this.dashboardService.getDepartmentsByEnterpriseId(enterpriseId);

    obs$.subscribe({
      next: (deps) => {
        if (deps && deps.length > 0) {
          this.departmentOptions = deps;
          this.selectedDepartments = deps.map(d => d.DepartmentId);
        } else {
          this.departmentOptions = [];
          this.selectedDepartments = [];
        }
      },
      error: (err) => {
        this.departmentOptions = [];
        this.selectedDepartments = [];
        console.error('[Header] Failed to load departments for selected enterprise:', err);
      }
    });
  }

  /**
   * Starts browser speech recognition. Supported browsers generally include
   * Chrome and Edge. The browser will ask the user for microphone permission.
   */
  startVoiceSearch(): void {
    if (this.isListening) {
      this.stopVoiceSearch();
      return;
    }

    const browserWindow = window as any;
    const SpeechRecognition =
      browserWindow.SpeechRecognition || browserWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      this.voiceError = 'Voice search is not supported in this browser. Please use a recent version of Chrome or Edge.';
      return;
    }

    this.voiceError = '';

    try {
      const recognition = new SpeechRecognition();
      this.speechRecognition = recognition;
      recognition.lang = 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        this.ngZone.run(() => {
          this.isListening = true;
          this.voiceError = '';
        });
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result.isFinal) {
            finalTranscript += text;
          } else {
            interimTranscript += text;
          }
        }

        this.ngZone.run(() => {
          // Show interim speech in the search box while the user is speaking.
          if (interimTranscript.trim() && !finalTranscript.trim()) {
            this.searchQuery = this.cleanVoiceSearchText(interimTranscript);
          }

          if (finalTranscript.trim()) {
            const query = this.cleanVoiceSearchText(finalTranscript);
            this.searchQuery = query;
            if (query) {
              this.isVoiceSearchQuery = true;
              // Keep the existing department/date/search-in filters and API flow.
              this.executeSearch();
            }
          }
        });
      };

      recognition.onerror = (event: any) => {
        this.ngZone.run(() => {
          const error = event?.error;
          if (error === 'not-allowed' || error === 'service-not-allowed') {
            this.voiceError = 'Microphone access was blocked. Allow microphone access in your browser settings and try again.';
          } else if (error === 'no-speech') {
            this.voiceError = 'No speech detected. Please try speaking again.';
          } else if (error === 'audio-capture') {
            this.voiceError = 'No microphone was found. Check your microphone connection.';
          } else if (error && error !== 'aborted') {
            this.voiceError = `Voice recognition failed (${error}). Please try again.`;
          }
          this.isListening = false;
        });
      };

      recognition.onend = () => {
        this.ngZone.run(() => {
          this.isListening = false;
          this.speechRecognition = null;
        });
      };

      recognition.start();
    } catch (error) {
      this.isListening = false;
      this.speechRecognition = null;
      this.voiceError = 'Unable to start the microphone. Please try again.';
      console.error('[Global Search] Could not start speech recognition:', error);
    }
  }

  stopVoiceSearch(): void {
    if (this.speechRecognition) {
      try {
        this.speechRecognition.stop();
      } catch {
        // The browser may already have stopped recognition.
      }
      this.speechRecognition = null;
    }
    this.isListening = false;
  }

  private cleanVoiceSearchText(transcript: string): string {
    let query = (transcript || '').trim();

    // Convert commands such as "search for Bajaj" into the query "Bajaj".
    query = query.replace(
      /^(?:hey\s+)?(?:please\s+)?(?:search|find|look\s+for)\s+(?:for\s+)?/i,
      ''
    );

    return query.replace(/[.,!?;:]+$/g, '').trim();
  }

  onSearchQueryChange(value: string): void {
    this.searchQuery = value;
    // Typing manually must never be treated as a voice search.
    this.isVoiceSearchQuery = false;
  }

  executeSearch() {
    this.stopVoiceSearch();
    if (!this.searchQuery || !this.searchQuery.trim()) {
      return;
    }
    
    const now = new Date();
    let start = new Date();
    let fromDate: string | undefined;
    let toDate: string | undefined;

    if (this.selectedDateFilter === '1 week') {
      start.setDate(now.getDate() - 7);
      fromDate = start.toISOString();
      toDate = now.toISOString();
    } else if (this.selectedDateFilter === '1 month') {
      start.setMonth(now.getMonth() - 1);
      fromDate = start.toISOString();
      toDate = now.toISOString();
    } else if (this.selectedDateFilter === '90 days') {
      start.setDate(now.getDate() - 90);
      fromDate = start.toISOString();
      toDate = now.toISOString();
    }

    const payload = {
      departmentIds: this.selectedDepartments.length ? this.selectedDepartments : [0],
      pageNumber: 1,
      pageSize: 20,
      isVoiceSearch: this.isVoiceSearchQuery,
      fromDate,
      toDate
    } as any;

    if (this.selectedSearchTypes.includes('fileTitle')) {
      payload.fileTitle = this.searchQuery;
    }
    if (this.selectedSearchTypes.includes('fileNotes')) {
      payload.fileNotes = this.searchQuery;
    }
    if (this.selectedSearchTypes.includes('fileContent')) {
      payload.fileContent = this.searchQuery;
    }

    this.activeSearchQuery = this.searchQuery;
    this.dashboardService.globalSearchTrigger$.next(payload);
    this.isVoiceSearchQuery = false;
    this.displaySearchDialog = false;
    this.router.navigate(['/dashboard']);
  }

  clearGlobalSearch(event: Event) {
    event.stopPropagation();
    this.resetGlobalSearchState();
    this.router.navigate(['/dashboard']);
  }

  toggleTheme() {
    this.isDarkTheme = !this.isDarkTheme;
    localStorage.setItem('theme', this.isDarkTheme ? 'dark' : 'light');
    this.applyTheme(this.isDarkTheme);
  }

  private applyTheme(isDark: boolean) {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // The OOXML editor uses the shared Office theme contract, not Tailwind's
    // .dark class or the page's color-scheme alone.
    root.setAttribute('data-office-theme', isDark ? 'dark' : 'light');
  }

  loadEnterprises() {
    this.syncEnterpriseSelection();
    const user = this.authService.getCurrentUser();
    this.enterprises = user?.enterprises || [];
  }

  onEnterpriseChange(event: any) {
    const enterprise = event.value;
    if (enterprise) {
      // Enterprise switching uses the already-loaded session data; no profile lookup.
      this.authService.updateEnterprises(this.enterprises, enterprise);      
      this.loadDepartmentsForSearch();
    }
  }
}
