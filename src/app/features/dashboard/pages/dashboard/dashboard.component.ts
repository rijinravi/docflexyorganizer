import { Component, OnInit, OnDestroy, inject, ViewEncapsulation, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../../services/auth.service';
import { DashboardService, FileContent, Department, GlobalSearchPayload } from '../../../../services/dashboard.service';
import { Table, TableModule } from 'primeng/table';
import { InputTextModule } from 'primeng/inputtext';
import { DropdownModule } from 'primeng/dropdown';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { DateRangePickerModule } from '@syncfusion/ej2-angular-calendars';
import { UploaderModule, UploaderComponent } from '@syncfusion/ej2-angular-inputs';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService } from 'primeng/api';
import { DocumentScannerComponent } from './document-scanner.component';


@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule, 
    TableModule, 
    InputTextModule, 
    DropdownModule, 
    DialogModule, 
    ButtonModule, 
    DateRangePickerModule, 
    UploaderModule,
    ConfirmDialogModule,
    DocumentScannerComponent
  ],
    providers: [
    ConfirmationService
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  encapsulation: ViewEncapsulation.None
})
export class DashboardComponent implements OnInit, OnDestroy {
  @ViewChild('uploadObj') uploadObj?: UploaderComponent;
  @ViewChild('filesTable') filesTable?: Table;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private dashboardService = inject(DashboardService);
  public confirmationService= inject(ConfirmationService);

  enterpriseName = '';
  departmentName = '';
  departmentId: number | null = null;
  departments: Department[] = [];
  
  isGlobalSearchMode = false;
  globalSearchPayload: GlobalSearchPayload | null = null;

  files: FileContent[] = [];
  totalRecords = 0;
  pageNumber = 1;
  pageSize = 20;

  searchQuery = '';
  dateFilterOptions = [
    { label: '1 Week', value: '1 week' },
    { label: '1 Month', value: '1 month' },
    { label: '90 Days', value: '90 days' },
    { label: 'Custom Date', value: 'date' }
  ];
  selectedDateFilter = '90 days';

  /** Return the saved colour for this department, with a safe fallback. */
  getDepartmentColor(dept: Department): string {
    const raw = (dept as any)?.DepartmentColor ?? (dept as any)?.departmentColor;
    return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)
      ? raw
      : '#f59e0b';
  }

  get moveTargetDepartments(): Department[] {
    return this.departments.filter(dept => Number(dept.DepartmentId) !== Number(this.departmentId));
  }
  
  startDate?: string;
  endDate?: string;
  syncfusionDateRange: Date[] | null = null;

  isLoading = false;

  // Upload dialog state
  showUploadDialog = false;
  showDocumentScanner = false;
  scannedFileName = '';
  uploadTitle = '';
  selectedFile: File | null = null;
  uploadDepartmentId: number | null = null;
  allowedExtensions = '.pdf, .xls, .xlsx, .csv';
  readonly maxFileSizeBytes = 1024 * 1024 * 1024; // 1 GiB per document
  isUploading = false;
  uploadProgress = 0;
  uploadError = '';
  uploadSubmitted = false;
  isDeleteMode = false;
  isMoveMode = false;
  canMoveDocuments = false;
  showMoveDialog = false;
  targetDepartmentId: number | null = null;
  isMovingFiles = false;
  moveError = '';
  moveSuccess = '';
  selectedFiles: any[] = [];
 

  private subs = new Subscription();
  private filesRequestId = 0;
  private lastNoResultsAnnouncement = '';

  /** Announce an empty global-search result using the browser's built-in speech synthesis. */
  private announceNoSearchResults(query: string): void {
    const normalizedQuery = (query || '').trim();
    if (!normalizedQuery || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    // Avoid repeating the same announcement on pagination or duplicate refreshes.
    if (this.lastNoResultsAnnouncement === normalizedQuery) return;
    this.lastNoResultsAnnouncement = normalizedQuery;

    window.speechSynthesis.cancel();
    const message = `No matching documents were found for ${normalizedQuery}. Please try a different search term.`;
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }


  

  /** Team-member preview is strictly read-only, regardless of the member's normal permissions. */
  get isReadOnlyPreview(): boolean {
    return this.authService.isViewAsSession();
  }

  get isSpecialUser(): boolean {
    const user = this.authService.getCurrentUser() as any;
    const flag = user?.isSpecialUser ?? user?.IsSpecialUser;
    return flag === true || flag === 1 || (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
  }

  ngOnInit() {
    const user = this.authService.getCurrentUser();
    this.enterpriseName = user?.selectedEnterprise || 'Enterprise';

    this.authService.enterpriseChanged$.subscribe(ent => {
      if (ent) this.enterpriseName = ent;
    });

    this.loadDepartments();

    // Subscribe to global search trigger
    this.subs.add(
      this.dashboardService.globalSearchTrigger$.subscribe(payload => {
        if (payload) {
          this.isGlobalSearchMode = true;
          this.globalSearchPayload = payload;
          this.departmentId = null;
          this.departmentName = 'Global Search Results';
          this.pageNumber = payload.pageNumber;
          this.pageSize = payload.pageSize;
          this.loadFiles();
        } else {
          this.isGlobalSearchMode = false;
          this.globalSearchPayload = null;
        }
      })
    );

    this.subs.add(
      this.route.paramMap.subscribe(params => {
        const idParam = params.get('departmentId');
        if (idParam) {
          this.isGlobalSearchMode = false;
          this.globalSearchPayload = null;
          this.departmentId = Number(idParam);
          this.resolveDepartmentName();
          this.loadFiles();
        } else if (!this.isGlobalSearchMode) {
          this.departmentId = null;
          this.departmentName = '';
          this.files = [];
        }
      })
    );
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }

  
  resolveDepartmentName() {
    if (this.departmentId && this.departments.length > 0) {
      const dept = this.departments.find(d => d.DepartmentId === this.departmentId);
      this.departmentName = dept ? dept.DepartmentName : `Department ${this.departmentId}`;
    }
  }

  getFileDepartmentName(file: any): string {
    if (file && file.DepartmentName) {
      return file.DepartmentName;
    }
    const deptId = file?.DepartmentId || file?.DepartmentID || file?.departmentId || file?.departmentID;
    if (deptId && this.departments.length > 0) {
      const dept = this.departments.find(d => d.DepartmentId === Number(deptId));
      if (dept) return dept.DepartmentName;
    }
    return this.departmentName && this.departmentName !== 'Global Search Results' ? this.departmentName : '—';
  }

  navigateToDepartment(deptId: number) {
    this.router.navigate(['/dashboard', deptId]);
  }

  goBack() {
    this.isGlobalSearchMode = false;
    this.globalSearchPayload = null;

    // Department document lists are opened from the Enterprise Overview.
    // Return directly to that overview instead of the legacy department landing route.
    this.router.navigate(['/enterprise-selection']);
  }

  loadFiles(expectedFileId?: number, indexingAttempt: number = 0, expectedDepartmentId?: number) {
    if (!this.departmentId && !this.isGlobalSearchMode) return;

    this.isLoading = true;
    const requestId = ++this.filesRequestId;

    let payload: GlobalSearchPayload;
    if (this.isGlobalSearchMode && this.globalSearchPayload) {
      payload = {
        ...this.globalSearchPayload,
        pageNumber: this.pageNumber,
        pageSize: this.pageSize
      };
    } else {
      this.resolveDateRange();
      payload = {
        departmentIds: [this.departmentId!],
        pageNumber: this.pageNumber,
        pageSize: this.pageSize
      };
      if (this.searchQuery) payload.fileTitle = this.searchQuery;
      if (this.startDate) payload.fromDate = this.startDate;
      if (this.endDate) payload.toDate = this.endDate;
    }

    this.dashboardService.searchFiles(payload).subscribe({
      next: (res) => {
        // Ignore stale responses when a newer refresh/search has started.
        if (requestId !== this.filesRequestId) return;

        this.files = res?.Files || [];
        this.totalRecords = res?.TotalRecords || 0;
        this.isLoading = false;

        // The upload endpoint persists the file before the background
        // indexing worker makes it searchable. Retry a bounded number of
        // times using the returned FileContentID so the user does not need
        // to refresh the page manually.
        if (expectedFileId && expectedDepartmentId &&
            !this.files.some(file => Number(file.FileContentID || (file as any).fileContentID) === Number(expectedFileId)) &&
            indexingAttempt < 12) {
          setTimeout(() => {
            const stillOnExpectedDepartment =
              (!this.isGlobalSearchMode && Number(this.departmentId) === Number(expectedDepartmentId)) ||
              (this.isGlobalSearchMode &&
                (this.globalSearchPayload?.departmentIds || []).map(Number).includes(Number(expectedDepartmentId)));
            if (stillOnExpectedDepartment) {
              this.loadFiles(expectedFileId, indexingAttempt + 1, expectedDepartmentId);
            }
          }, 750);
        }

        // Speak only for an actual global search, not for an empty department.
        if (this.isGlobalSearchMode && this.files.length === 0 && this.totalRecords === 0) {
          const searchTerm = this.globalSearchPayload?.fileTitle ||
            this.globalSearchPayload?.fileContent || '';
          // Speak the no-results announcement only when the search originated
          // from the microphone. Typed searches use the on-screen empty state.
          if ((this.globalSearchPayload as any)?.isVoiceSearch === true) {
            this.announceNoSearchResults(searchTerm);
          }
        } else if (this.files.length > 0) {
          this.lastNoResultsAnnouncement = '';
        }
      },
      error: (err) => {
        if (requestId !== this.filesRequestId) return;

        console.error('Failed to load files', err);
        this.isLoading = false;
      }
    });
  }

  // SQL FileContent.CreatedDate is stored as server-local DateTime in the
  // existing application. Send local wall-clock values without converting to
  // UTC (toISOString shifts India time by 5h30m and can hide recent uploads).
  private toLocalDateTimeString(value: Date): string {
    const pad = (part: number) => String(part).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}` +
      `T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
  }

  resolveDateRange() {
    const now = new Date();
    const start = new Date(now);

    if (this.selectedDateFilter === '1 week') {
      start.setDate(now.getDate() - 7);
      this.startDate = this.toLocalDateTimeString(start);
      this.endDate = this.toLocalDateTimeString(now);
    } else if (this.selectedDateFilter === '1 month') {
      start.setMonth(now.getMonth() - 1);
      this.startDate = this.toLocalDateTimeString(start);
      this.endDate = this.toLocalDateTimeString(now);
    } else if (this.selectedDateFilter === '90 days') {
      start.setDate(now.getDate() - 90);
      this.startDate = this.toLocalDateTimeString(start);
      this.endDate = this.toLocalDateTimeString(now);
    } else if (this.selectedDateFilter === 'date') {
      if (this.syncfusionDateRange && this.syncfusionDateRange.length === 2) {
        const rangeStart = new Date(this.syncfusionDateRange[0]);
        const rangeEnd = new Date(this.syncfusionDateRange[1]);
        rangeStart.setHours(0, 0, 0, 0);
        rangeEnd.setHours(23, 59, 59, 999);
        this.startDate = this.toLocalDateTimeString(rangeStart);
        this.endDate = this.toLocalDateTimeString(rangeEnd);
      } else {
        this.startDate = undefined;
        this.endDate = undefined;
      }
    } else {
      this.startDate = undefined;
      this.endDate = undefined;
    }
  }

  onSearch() {
    this.pageNumber = 1;
    this.loadFiles();
  }

  /**
   * Refresh the document grid after an upload.
   * Reset the PrimeNG lazy-table offset as well as the API page number;
   * otherwise the table can remain on its previous page while the component
   * requests page 1, leaving the displayed grid and paginator out of sync.
   */
  private refreshFileGridAfterUpload(expectedFileId?: number, expectedDepartmentId?: number): void {
    this.pageNumber = 1;
    this.selectedFiles = [];

    if (this.filesTable) {
      this.filesTable.first = 0;
      this.filesTable.rows = this.pageSize;
    }

    this.loadFiles(expectedFileId, 0, expectedDepartmentId);
    this.loadDepartments();
  }

  onFilterChange() {
    this.pageNumber = 1;
    if (this.selectedDateFilter !== 'date') {
      this.syncfusionDateRange = null;
      this.loadFiles();
    }
  }

  onCustomDateSelect(args: any) {
    if (args.value && args.value.length === 2) {
      this.syncfusionDateRange = args.value;
      this.loadFiles();
    }
  }

  onPage(event: any) {
    // PrimeNG table passes first (offset) and rows
    this.pageNumber = (event.first / event.rows) + 1;
    this.pageSize = event.rows;
    this.loadFiles();
  }

  onRowClick(file: FileContent) {
    const deptId = file.DepartmentId || file.DepartmentID || (file as any).departmentId || (file as any).departmentID || this.departmentId;
    const deptName = this.getFileDepartmentName(file);
    const stateObj = {
      departmentName: (deptName && deptName !== '—' && deptName !== 'Global Search Results') ? deptName : undefined,
      returnUrl: this.router.url
    };

    if (deptId && file && file.FileContentID) {
      this.router.navigate(['/dashboard', deptId, 'file', file.FileContentID], {
        state: stateObj,
        queryParams: { returnUrl: this.router.url }
      });
    } else if (file && file.FileContentID) {
      const fallbackDeptId = this.departments.length > 0 ? this.departments[0].DepartmentId : 1;
      this.router.navigate(['/dashboard', fallbackDeptId, 'file', file.FileContentID], {
        state: stateObj,
        queryParams: { returnUrl: this.router.url }
      });
    }
  }

  loadDepartments() {
    const user = this.authService.getCurrentUser();
    const enterpriseId = user?.selectedEnterpriseId ? Number(user.selectedEnterpriseId) : 0;

    this.canMoveDocuments = false;
    if (enterpriseId > 0) {
      this.subs.add(this.dashboardService.canMoveDocuments(enterpriseId).subscribe({
        next: result => this.canMoveDocuments = result?.canMove === true,
        error: () => this.canMoveDocuments = false
      }));
    }

    const obs$ = this.dashboardService.getDepartmentsByEnterpriseId(enterpriseId);

    
    this.subs.add(
      obs$.subscribe({
        next: (deps) => {
          if (deps && deps.length > 0) {
            this.departments = deps;
            this.resolveDepartmentName();
          }
          // } else if (enterpriseId > 0) {
          //   this.dashboardService.getDepartments().subscribe(allDeps => {
          //     this.departments = allDeps || [];
          //     this.resolveDepartmentName();
          //   });
          // }
        },
        error: () => {
          this.dashboardService.getDepartments().subscribe(allDeps => {
            this.departments = allDeps || [];
            this.resolveDepartmentName();
          });
        }
      })
    );
  }

  openUploadModal() {
    if (this.isSpecialUser || this.isReadOnlyPreview) return;
    this.showUploadDialog = true;
    this.uploadTitle = '';
    this.selectedFile = null;
    this.scannedFileName = '';
    this.uploadError = '';
    this.uploadSubmitted = false;
    this.uploadDepartmentId = this.departmentId || (this.departments.length > 0 ? this.departments[0].DepartmentId : null);
    setTimeout(() => {
      this.uploadObj?.clearAll();
      (this.uploadObj as any)?.removeActionButtons?.();
    }, 50);
  }

  closeUploadModal() {
    this.showUploadDialog = false;
    this.showDocumentScanner = false;
    this.uploadTitle = '';
    this.selectedFile = null;
    this.scannedFileName = '';
    this.uploadError = '';
    this.uploadSubmitted = false;
    this.uploadProgress = 0;
    this.uploadObj?.clearAll();
  }

  onFileSelect(args: any) {
    if (args.filesData && args.filesData.length > 0) {
      // Strictly allow only one file to be uploaded
      if (args.filesData.length > 1) {
        args.filesData = [args.filesData[0]];
      }

      // If a previous file exists in the uploader list, remove it so only one file shows
      const currentFiles = this.uploadObj?.getFilesData() || [];
      if (currentFiles.length > 1) {
        for (let i = 0; i < currentFiles.length - 1; i++) {
          this.uploadObj?.remove(currentFiles[i]);
        }
      }

      const fileInfo = args.filesData[0];
      this.selectedFile = fileInfo.rawFile || (fileInfo as unknown as File);
      this.scannedFileName = '';
      this.uploadError = '';

      if (this.selectedFile && this.selectedFile.size > this.maxFileSizeBytes) {
        this.uploadError = 'The maximum individual file size is 1 GB.';
        this.selectedFile = null;
        this.uploadObj?.remove(fileInfo);
        return;
      }

      if (!this.uploadTitle) {
        const fileName = fileInfo.name || '';
        const nameWithoutExt = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
        this.uploadTitle = nameWithoutExt;
      }
    }

    // Always remove internal CLEAR and UPLOAD action buttons
    setTimeout(() => {
      (this.uploadObj as any)?.removeActionButtons?.();
    }, 0);
  }

  onFileRemove(args: any) {
    this.selectedFile = null;
    this.scannedFileName = '';
  }

  openDocumentScanner(): void {
    if (this.isReadOnlyPreview || this.isSpecialUser || this.isUploading) return;
    this.showDocumentScanner = true;
  }

  onScannedPdfReady(file: File): void {
    this.selectedFile = file;
    this.scannedFileName = file.name;
    this.uploadTitle = file.name.replace(/\.pdf$/i, '');
    this.uploadError = '';
    this.uploadSubmitted = false;
    this.showDocumentScanner = false;
    this.uploadObj?.clearAll();
  }


  onDeleteButtonClick(): void {
  if (this.isSpecialUser || this.isReadOnlyPreview) return;
  this.isMoveMode = false;

  // First click - enable selection mode
  if (!this.isDeleteMode) {
    this.isDeleteMode = true;
    this.selectedFiles = [];
    return;
  }

  // Nothing selected
  if (this.selectedFiles.length === 0) {
    return;
  }

  const ids = this.selectedFiles.map(
    x => x.FileContentID
  );

  this.confirmationService.confirm({
    message: `
      <div class="text-sm text-gray-600">
        Are you sure you want to delete
        <span class="font-semibold text-gray-800">
          ${ids.length} document${ids.length > 1 ? 's' : ''}
        </span>?
        <div class="mt-2 text-xs text-gray-500">
          This action will remove the selected documents from the document list.
        </div>
      </div>
    `,
    accept: () => {
      this.deleteSelectedFiles(ids);
    }
  });
}

  toggleMoveMode(): void {
    if (this.isSpecialUser || this.isReadOnlyPreview || this.isGlobalSearchMode || !this.canMoveDocuments) return;
    this.isMoveMode = !this.isMoveMode;
    this.isDeleteMode = false;
    this.selectedFiles = [];
    this.moveError = '';
    this.moveSuccess = '';
  }

  openMoveDialog(): void {
    if (!this.isMoveMode || this.selectedFiles.length === 0) return;
    this.targetDepartmentId = null;
    this.moveError = '';
    this.showMoveDialog = true;
  }

  closeMoveDialog(): void {
    if (this.isMovingFiles) return;
    this.showMoveDialog = false;
    this.moveError = '';
  }

  confirmMoveFiles(): void {
    if (this.isSpecialUser || this.isReadOnlyPreview || this.isMovingFiles) return;
    if (!this.targetDepartmentId) {
      this.moveError = 'Select a destination department.';
      return;
    }

    const ids = this.selectedFiles
      .map(file => Number(file.FileContentID))
      .filter(id => Number.isInteger(id) && id > 0);
    if (!ids.length) {
      this.moveError = 'Select at least one document.';
      return;
    }

    this.isMovingFiles = true;
    this.moveError = '';
    this.dashboardService.moveFiles(ids, this.targetDepartmentId).subscribe({
      next: (response: any) => {
        this.isMovingFiles = false;
        this.showMoveDialog = false;
        this.moveSuccess = response?.message || 'Documents moved successfully.';
        this.selectedFiles = [];
        this.isMoveMode = false;
        this.isDeleteMode = false;
        this.loadFiles();
        this.loadDepartments();
      },
      error: (error: any) => {
        this.isMovingFiles = false;
        this.moveError = error?.error?.message ||
          error?.error ||
          'Unable to move the selected documents. Please verify your permissions and try again.';
      }
    });
  }

deleteSelectedFiles(ids: number[]): void {
  if (this.isSpecialUser) return;

  this.dashboardService.deleteFiles(ids)
    .subscribe({
      next: () => {

        this.selectedFiles = [];
        this.isDeleteMode = false;

        // Reload grid
        this.onSearch();
      },

      error: (error) => {
        console.error('Delete failed:', error);
      }
    });
}

  submitUpload() {
    if (this.isReadOnlyPreview || this.isUploading) return;
    this.uploadSubmitted = true;
    this.uploadError = '';

    if (!this.uploadTitle || !this.uploadTitle.trim()) {
      this.uploadError = 'File title is required.';
      return;
    }

    if (!this.selectedFile) {
      this.uploadError = 'A file is required (.pdf, .xlsx, .xls, .csv).';
      return;
    }
    if (this.selectedFile.size > this.maxFileSizeBytes) {
      this.uploadError = 'The maximum individual file size is 1 GB.';
      return;
    }

    const deptId = this.departmentId || this.uploadDepartmentId;
    if (!deptId) {
      this.uploadError = 'Department is required.';
      return;
    }

    const formData = new FormData();
    formData.append('FileTitle', this.uploadTitle.trim());
    formData.append('File', this.selectedFile);
    formData.append('DepartmentId', String(deptId));
    formData.append('FileStatus', '1');

    this.isUploading = true;
    this.uploadProgress = 0;
    this.dashboardService.uploadFile(formData).subscribe({
      next: (event: any) => {
        if (event.type === HttpEventType.UploadProgress) {
          this.uploadProgress = event.total
            ? Math.round((event.loaded / event.total) * 100)
            : 0;
          return;
        }

        if (event.type !== HttpEventType.Response) return;
        const response = event.body;
        const uploadedFileId = Number(response?.FileContentID || response?.fileContentID || 0);
        this.isUploading = false;
        this.uploadProgress = 100;

        // The file upload itself succeeded. Indexing is a background/search
        // capability and must not keep the upload dialog open or block the grid.
        // Keep diagnostics in the browser console for support without showing
        // an indexing warning to the end user.
        if (response && response.ContentIndexingSucceeded === false) {
          console.warn('Document uploaded, but content indexing failed:',
            response.ContentIndexingMessage || response);
        }

        this.closeUploadModal();

        // Reset the current view so the newly uploaded file cannot be hidden by
        // a previous title filter or a later page. Recompute the relative date
        // range each time and issue a fresh request after the upload response
        // has completed. The short defer also avoids overlapping the upload
        // dialog/uploader teardown with the grid refresh (notably on repeat uploads).
        this.pageNumber = 1;
        this.searchQuery = '';
        this.selectedFiles = [];
        this.isDeleteMode = false;

        if (this.departmentId && Number(this.departmentId) === Number(deptId)) {
          // Recompute the date range so the new document is included, then
          // reset both the PrimeNG paginator and the API page before reloading.
          this.resolveDateRange();
          setTimeout(() => this.refreshFileGridAfterUpload(uploadedFileId || undefined, Number(deptId)), 100);
        } else if (this.isGlobalSearchMode) {
          const includedDepartmentIds = this.globalSearchPayload?.departmentIds || [];
          if (includedDepartmentIds.map(Number).includes(Number(deptId))) {
            setTimeout(() => this.refreshFileGridAfterUpload(uploadedFileId || undefined, Number(deptId)), 100);
          } else {
            // The upload is outside the current global-search scope.
            this.router.navigate(['/dashboard', Number(deptId)]);
          }
        } else {
          this.loadDepartments();
        }
      },
      error: (err) => {
        this.isUploading = false;
        this.uploadProgress = 0;
        console.error('Upload failed', err);
        this.uploadError = err?.status === 413
          ? 'This upload would exceed your organization’s available storage limit. Please upgrade your subscription or remove existing documents to free up storage space.'
          : (err?.error?.message || err?.message || 'Failed to upload file. Please try again.');
      }
    });
  }

  
}
