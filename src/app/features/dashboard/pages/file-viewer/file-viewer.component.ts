import { Component, OnInit, OnDestroy, AfterViewChecked, inject, ViewEncapsulation, ViewChild, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { NgxExtendedPdfViewerModule, NgxExtendedPdfViewerService, PDFNotificationService } from 'ngx-extended-pdf-viewer';
import * as XLSX from 'xlsx';
import { SpreadsheetEditorHostComponent } from './spreadsheet-editor-host.component';
import { AuthService } from '../../../../services/auth.service';
import { DashboardService, FileContentDataResponse, FileNote, Department, DocumentInsightsResponse, DocumentVersionHistoryItem } from '../../../../services/dashboard.service';

@Component({
  selector: 'app-file-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, DialogModule, ButtonModule, TextareaModule, NgxExtendedPdfViewerModule, SpreadsheetEditorHostComponent],
  templateUrl: './file-viewer.component.html',
  styleUrl: './file-viewer.component.scss',
  encapsulation: ViewEncapsulation.None
})
export class FileViewerComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('pdfviewer') public pdfViewerControl?: any;
  @ViewChild('excelEditor') public excelEditorControl?: SpreadsheetEditorHostComponent;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private dashboardService = inject(DashboardService);
  private pdfSearchService = inject(NgxExtendedPdfViewerService);
  private pdfNotificationService = inject(PDFNotificationService);
  private ngZone = inject(NgZone);

  enterpriseName = '';
  departmentName = '';
  departmentId: number | null = null;
  fileId: number | null = null;
  private returnUrl: string | null = null;
  fileName = '';

  isPdf = false;
  isExcel = false;

  /** A team-member preview must never expose document mutation or export actions. */
  isHistoricalVersionPreview = false;

  get isReadOnlyPreview(): boolean {
    return this.authService.isViewAsSession() || this.isHistoricalVersionPreview;
  }

  pdfDocumentPath: string = '';
  base64Data: string = ''; // Legacy helper only; normal viewing uses Blob URLs.
  hasDocumentContent = false; // Enables actions after the document Blob has loaded.
  private documentObjectUrl: string | null = null;
  private documentBlob: Blob | null = null;

  pdfPage = 1;
  pdfPageCount = 0;
  pdfFindText = '';
  private pdfViewerApp: any = null;
  private pdfViewerReady = false;
  pdfAnnotationMatches: Array<{ id: string; pageNumber: number; text: string }> = [];
  private pdfAnnotationSearchTerm = '';
  private pdfAnnotationSearchRequestId = 0;

  // PDF annotations are embedded in the PDF before replacing the stored document.
  hasUnsavedPdfAnnotations = false;
  showReplacePdfConfirmation = false;
  isSavingPdfAnnotations = false;
  pdfAnnotationSaveMessage = '';
  pdfVersionLimitReached = false;

  isLoading = true;

  // Document Insights are generated only when the user explicitly requests them.
  isExtractingInsights = false;
  showInsightsPanel = false;
  insightsError = '';
  documentInsights: DocumentInsightsResponse | null = null;

  // Shared PDF/Excel voice search using the browser Web Speech API.
  isVoiceListening = false;
  voiceSearchText = '';
  voiceSearchMessage = '';
  voiceSearchMatches: string[] = [];
  voiceSearchMatchIndex = -1;
  // Populated by Syncfusion's textSearchComplete event for PDF searches.
  voiceSearchResultCount: number | null = null;
  private speechRecognition: any = null;
  private voiceStatusAutoHideTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleVoiceStatusAutoHide(delayMs = 5000): void {
    if (this.voiceStatusAutoHideTimer) clearTimeout(this.voiceStatusAutoHideTimer);
    this.voiceStatusAutoHideTimer = setTimeout(() => this.ngZone.run(() => {
      if (!this.isVoiceListening && this.voiceSearchMessage.startsWith('No speech was detected.')) {
        this.voiceSearchMessage = '';
        this.voiceSearchResultCount = null;
      }
      this.voiceStatusAutoHideTimer = null;
    }), delayMs);
  }
  // Prevent an older asynchronous PDF search from replacing a newer result.
  private pdfSearchRequestId = 0;
  private isVoicePdfSearchPending = false;
  private pdfVoiceSearchAnnouncementTimer: ReturnType<typeof setTimeout> | null = null;
  private announceVoiceSearchResult(message: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }


  // Document version history
  showVersionHistoryDialog = false;
  versionHistory: DocumentVersionHistoryItem[] = [];
  isLoadingVersionHistory = false;
  isRestoringVersion = false;
  versionHistoryError = '';
  pendingRestoreVersion: DocumentVersionHistoryItem | null = null;
  pendingDeleteVersion: DocumentVersionHistoryItem | null = null;
  isDeletingVersion = false;

  // Notes Dialog
  showNotesDialog = false;
  notesList: FileNote[] = [];
  newNoteText = '';
  isSavingNote = false;
  isLoadingNotes = false;
  showDeleteNoteDialog = false;
  notePendingDeletion: FileNote | null = null;
  isDeletingNote = false;
  deleteNoteError = '';


  workbook: XLSX.WorkBook | null = null;
  excelEditorBytes: Uint8Array | undefined;
  hasUnsavedExcelChanges = false;
  showReplaceExcelConfirmation = false;
  isSavingExcel = false;
  excelSaveMessage = '';
  excelVersionLimitReached = false;
  excelWorkbookWarnings: string[] = [];
  worksheetNames: string[] = [];
  activeWorksheet = '';
  worksheetRows: Array<{ cells: string[]; originalRow: number }> = [];
  worksheetColumns: number[] = [];
  spreadsheetSearchTerm = '';
  spreadsheetMatches: Array<{ sheet: string; row: number; column: number }> = [];
  spreadsheetMatchIndex = -1;
  spreadsheetMessage = '';
  selectedExcelCellAddress = 'A1';
  selectedExcelCellValue = '';
  private excelRenderLimit = 5000;
  private pendingExcelScroll = false;

  private subs = new Subscription();
  private spreadsheetOpenStarted = false;

  ngOnInit() {
    const navigationState = history.state || this.router.getCurrentNavigation()?.extras?.state || {};
    const navState = navigationState.departmentName;
    const requestedReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || navigationState.returnUrl;
    // Return to the exact department document list that opened this file.
    // Reject file-viewer URLs to avoid navigating back into another viewer route.
    if (typeof requestedReturnUrl === 'string' &&
        requestedReturnUrl.startsWith('/dashboard/') &&
        !/\/file\//i.test(requestedReturnUrl)) {
      this.returnUrl = requestedReturnUrl;
    }
    if (navState && navState !== '—' && navState !== 'Global Search Results') {
      this.departmentName = navState;
    }

    const user = this.authService.getCurrentUser();
    this.enterpriseName = user?.selectedEnterprise || 'Enterprise';

    this.subs.add(
      this.authService.enterpriseChanged$.subscribe(ent => {
        if (ent) this.enterpriseName = ent;
      })
    );

    this.subs.add(
      this.route.paramMap.subscribe(params => {
        const dId = params.get('departmentId');
        const fId = params.get('fileId');

        if (dId && fId) {
          this.departmentId = Number(dId);
          this.fileId = Number(fId);
          this.loadDepartmentName();
          this.loadFile();
        }
      })
    );
  }

  ngOnDestroy() {
    this.stopVoiceSearch();
    if (this.pdfVoiceSearchAnnouncementTimer) clearTimeout(this.pdfVoiceSearchAnnouncementTimer);
    this.subs.unsubscribe();
    if (this.documentObjectUrl) URL.revokeObjectURL(this.documentObjectUrl);
  }

  loadDepartmentName() {
    const user = this.authService.getCurrentUser();
    const enterpriseId = user?.selectedEnterpriseId ? Number(user.selectedEnterpriseId) : 0;
    const obs$ = enterpriseId > 0
      ? this.dashboardService.getDepartmentsByEnterpriseId(enterpriseId)
      : this.dashboardService.getDepartments();

    this.subs.add(
      obs$.subscribe({
        next: (deps) => {
          if (deps && deps.length > 0) {
            const dept = deps.find(d => d.DepartmentId === this.departmentId);
            if (dept) {
              this.departmentName = dept.DepartmentName;
              return;
            }
          }
          if (enterpriseId > 0) {
            this.dashboardService.getDepartments().subscribe(allDeps => {
              const dept = allDeps?.find(d => d.DepartmentId === this.departmentId);
              if (dept) {
                this.departmentName = dept.DepartmentName;
              } else if (!this.departmentName && this.departmentId) {
                this.departmentName = `Department ${this.departmentId}`;
              }
            });
          } else if (!this.departmentName && this.departmentId) {
            this.departmentName = `Department ${this.departmentId}`;
          }
        },
        error: () => {
          this.dashboardService.getDepartments().subscribe(allDeps => {
            const dept = allDeps?.find(d => d.DepartmentId === this.departmentId);
            if (dept) {
              this.departmentName = dept.DepartmentName;
            } else if (!this.departmentName && this.departmentId) {
              this.departmentName = `Department ${this.departmentId}`;
            }
          });
        }
      })
    );
  }

  loadFile() {
    if (!this.fileId) return;
    this.isHistoricalVersionPreview = false;
    this.isLoading = true;
    this.documentBlob = null;
    this.hasDocumentContent = false;
    this.base64Data = '';
    this.pdfDocumentPath = '';
    this.isPdf = false;
    this.isExcel = false;
    this.spreadsheetOpenStarted = false;
    this.workbook = null;
    this.excelEditorBytes = undefined;
    this.hasUnsavedExcelChanges = false;
    this.excelWorkbookWarnings = [];
    this.worksheetNames = [];
    this.worksheetRows = [];
    this.worksheetColumns = [];
    this.spreadsheetMatches = [];
    this.pdfViewerApp = null;
    this.pdfViewerReady = false;

    this.dashboardService.getFileContent(this.fileId).subscribe({
      next: (res: FileContentDataResponse) => {
        const sourcePath = res.FilePath || res.FileTitle || 'document.xlsx';
        const sourceName = String(sourcePath).split(/[\\/]/).pop() || 'document.xlsx';
        const title = res.FileTitle || sourceName;
        const titleHasExtension = /\.(xlsx|xls)$/i.test(title);
        const pathExtension = sourceName.match(/\.(xlsx|xls)$/i);
        this.fileName = titleHasExtension ? title : (pathExtension ? `${title}${pathExtension[0]}` : title);
        this.documentInsights = null;
        this.showInsightsPanel = false;
        this.insightsError = '';

        if (res.DepartmentId && !this.departmentName) {
          this.departmentId = Number(res.DepartmentId);
          this.loadDepartmentName();
        }

        const lowerTitle = (res.FilePath || res.FileTitle || '').toLowerCase();
        this.isPdf = lowerTitle.endsWith('.pdf');
        this.isExcel = lowerTitle.endsWith('.xlsx') || lowerTitle.endsWith('.xls');
        this.spreadsheetOpenStarted = false;

        this.dashboardService.downloadFileContent(this.fileId!).subscribe({
          next: (blob: Blob) => {
            if (this.documentObjectUrl) URL.revokeObjectURL(this.documentObjectUrl);
            if (!blob || blob.size === 0) {
              console.error('Downloaded document is empty.');
              this.isLoading = false;
              return;
            }
            this.documentBlob = blob;
            this.hasDocumentContent = true;
            this.documentObjectUrl = URL.createObjectURL(blob);
            this.base64Data = '';
            if (this.isPdf) this.pdfDocumentPath = this.documentObjectUrl;
            if (this.isExcel) this.openExcelWorkbook(blob);
            else this.isLoading = false;
          },
          error: (err) => {
            console.error('Failed to download document content', err);
            this.isLoading = false;
          }
        });
      },
      error: (err) => {
        console.error('Failed to load file metadata', err);
        this.isLoading = false;
      }
    });
  }

  private openExcelWorkbook(blob: Blob): void {
    blob.arrayBuffer().then(buffer => {
      if (this.documentBlob !== blob) return;
      try {
        this.excelEditorBytes = new Uint8Array(buffer);
        this.workbook = XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: true });
        this.hasUnsavedExcelChanges = false;
        this.worksheetNames = this.workbook.SheetNames || [];
        this.activeWorksheet = this.worksheetNames[0] || '';
        this.renderWorksheet();
      } catch (error) {
        console.error('Excel workbook parsing failed:', error);
        this.spreadsheetMessage = 'This Excel file could not be opened. It may be corrupted, encrypted, or use an unsupported format.';
      }
      this.isLoading = false;
    }).catch(error => {
      console.error('Excel workbook reading failed:', error);
      this.spreadsheetMessage = 'Unable to read this Excel file.';
      this.isLoading = false;
    });
  }

  onExcelDirtyChange(dirty: boolean): void {
    this.hasUnsavedExcelChanges = !!dirty;
  }

  onExcelSheetChange(event: { index: number; name: string }): void {
    if (!event || !Number.isInteger(event.index) || !event.name) return;
    this.activeWorksheet = event.name;
    this.spreadsheetMatches = [];
    this.spreadsheetMatchIndex = -1;
  }

  onExcelWorkbookWarning(warnings: string[]): void {
    this.excelWorkbookWarnings = Array.isArray(warnings) ? warnings : [];
  }

  requestSaveExcel(): void {
    if (!this.hasUnsavedExcelChanges || this.isReadOnlyPreview || !this.excelEditorControl || this.isSavingExcel || !this.fileId) return;

    // Match PDF save: check the updated-version limit before asking to replace.
    this.excelSaveMessage = '';
    this.excelVersionLimitReached = false;
    this.dashboardService.getDocumentVersionHistory(this.fileId).subscribe({
      next: items => {
        const updatedVersionCount = (items || []).filter(version => !version.IsOriginal).length;
        if (updatedVersionCount >= 4) {
          this.excelVersionLimitReached = true;
          this.excelSaveMessage = "You've reached the 4-updated-version limit. Delete an older updated version from Version History before replacing this workbook. The original copy is protected.";
        }
        this.showReplaceExcelConfirmation = true;
      },
      error: error => {
        this.excelVersionLimitReached = true;
        this.excelSaveMessage = error?.error?.message || 'Unable to check version history. Please try again before replacing the workbook.';
        this.showReplaceExcelConfirmation = true;
      }
    });
  }

  handleExcelSaveConfirmationAction(): void {
    if (this.isSavingExcel) return;
    if (this.excelVersionLimitReached) {
      this.showReplaceExcelConfirmation = false;
      this.excelVersionLimitReached = false;
      this.excelSaveMessage = '';
      return;
    }
    this.confirmSaveExcel();
  }

  confirmSaveExcel(): void {
    if (!this.fileId || !this.excelEditorControl || this.isSavingExcel || this.isReadOnlyPreview) return;
    this.showReplaceExcelConfirmation = false;
    this.isSavingExcel = true;
    this.excelSaveMessage = 'Preparing edited workbook…';
    this.excelEditorControl.save().then(blob => {
      if (!blob || blob.size === 0) throw new Error('The spreadsheet editor returned an empty workbook.');
      const outputName = /\.xlsx$/i.test(this.fileName)
        ? this.fileName
        : this.fileName.replace(/\.xls$/i, '.xlsx') + (/\.xls$/i.test(this.fileName) ? '' : '.xlsx');
      const formData = new FormData();
      formData.append('file', blob, outputName);
      this.dashboardService.replaceExcelDocument(this.fileId!, formData).subscribe({
        next: () => {
          this.hasUnsavedExcelChanges = false;
          this.excelEditorControl?.markClean();
          this.excelSaveMessage = 'Changes saved to the existing workbook.';
          this.isSavingExcel = false;
          this.loadFile();
        },
        error: error => {
          console.error('Excel replacement failed:', error);
          this.isSavingExcel = false;
          this.excelSaveMessage = error?.error?.code === 'version_limit_reached'
            ? "You've reached the 4-updated-version limit. Delete an older updated version from Version History before replacing this workbook. The original copy is protected."
            : (error?.error?.message || 'Unable to save changes. Your existing workbook has not been replaced.');
          if (error?.error?.code === 'version_limit_reached') {
            this.excelVersionLimitReached = true;
            this.showReplaceExcelConfirmation = true;
          } else {
            this.showReplaceExcelConfirmation = true;
          }
        }
      });
    }).catch(error => {
      console.error('Excel export failed:', error);
      this.excelSaveMessage = error?.message || 'Unable to prepare the edited workbook.';
      this.isSavingExcel = false;
      this.showReplaceExcelConfirmation = true;
    });
  }

  selectWorksheet(name: string): void {
    if (!this.workbook || !this.worksheetNames.includes(name)) return;
    const sheetIndex = this.worksheetNames.indexOf(name);
    this.activeWorksheet = name;
    this.spreadsheetMatches = [];
    this.spreadsheetMatchIndex = -1;

    // mountEditorSurface intentionally renders only the worksheet canvas.
    // The host owns sheet navigation and switches the active sheet by index.
    this.excelEditorControl?.setActiveSheet(sheetIndex);
    this.renderWorksheet();
  }

  private renderWorksheet(): void {
    if (!this.workbook || !this.activeWorksheet) {
      this.worksheetRows = [];
      this.worksheetColumns = [];
      return;
    }
    const sheet = this.workbook.Sheets[this.activeWorksheet];
    if (!sheet) return;
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
    const lastRow = Math.min(range.e.r, range.s.r + this.excelRenderLimit - 1);
    const lastColumn = Math.min(range.e.c, range.s.c + 200);
    this.worksheetColumns = Array.from({ length: Math.max(0, lastColumn - range.s.c + 1) }, (_, i) => range.s.c + i);
    this.worksheetRows = [];
    this.selectedExcelCellAddress = `${this.excelColumnLabel(range.s.c)}${range.s.r + 1}`;
    this.selectExcelCell(range.s.r, range.s.c);
    for (let row = range.s.r; row <= lastRow; row++) {
      const cells: string[] = [];
      for (let column = range.s.c; column <= lastColumn; column++) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })] as XLSX.CellObject | undefined;
        cells.push(cell ? (cell.w !== undefined ? String(cell.w) : cell.v == null ? '' : String(cell.v)) : '');
      }
      this.worksheetRows.push({ cells, originalRow: row });
    }
    this.spreadsheetMessage = range.e.r - range.s.r + 1 > this.excelRenderLimit || range.e.c - range.s.c + 1 > 201
      ? 'Preview limited to the first 5,000 rows and 201 columns for performance.' : '';
  }

  excelCellId(row: number, column: number): string { return `excel-cell-${row}-${column}`; }

  excelColumnLabel(column: number): string {
    let value = column + 1;
    let label = '';
    while (value > 0) {
      const remainder = (value - 1) % 26;
      label = String.fromCharCode(65 + remainder) + label;
      value = Math.floor((value - 1) / 26);
    }
    return label;
  }

  selectExcelCell(row: number, column: number): void {
    this.selectedExcelCellAddress = `${this.excelColumnLabel(column)}${row + 1}`;
    const cell = this.workbook?.Sheets[this.activeWorksheet]?.[XLSX.utils.encode_cell({ r: row, c: column })] as XLSX.CellObject | undefined;
    this.selectedExcelCellValue = cell?.f ? `=${cell.f}` : (cell?.w !== undefined ? String(cell.w) : cell?.v == null ? '' : String(cell.v));
  }

  excelCellClass(row: number, column: number): string {
    const classes: string[] = [];
    const index = this.spreadsheetMatches.findIndex(m => m.sheet === this.activeWorksheet && m.row === row && m.column === column);
    if (index >= 0) classes.push(index === this.spreadsheetMatchIndex ? 'excel-search-current' : 'excel-search-match');
    if (this.selectedExcelCellAddress === `${this.excelColumnLabel(column)}${row + 1}`) classes.push('excel-active-cell');
    return classes.join(' ');
  }

  searchExcelText(searchTerm: string, fromVoice = false): void {
    if (!this.workbook) return;
    // Manual workbook Find should not open the voice-assistant status panel.
    if (!fromVoice) {
      this.voiceSearchText = '';
      this.voiceSearchMessage = '';
      this.voiceSearchResultCount = null;
    }
    const term = searchTerm.trim().toLocaleLowerCase();
    this.spreadsheetMatches = [];
    this.spreadsheetMatchIndex = -1;
    if (!term) { this.spreadsheetMessage = 'Enter text to search in this workbook.'; return; }
    for (const sheetName of this.worksheetNames) {
      const sheet = this.workbook.Sheets[sheetName];
      const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
      for (let row = range.s.r; row <= Math.min(range.e.r, range.s.r + 49999); row++) {
        for (let column = range.s.c; column <= Math.min(range.e.c, range.s.c + 500); column++) {
          const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })] as XLSX.CellObject | undefined;
          if (!cell || cell.v == null) continue;
          const value = cell.w !== undefined ? String(cell.w) : String(cell.v);
          if (value.toLocaleLowerCase().includes(term)) this.spreadsheetMatches.push({ sheet: sheetName, row, column });
        }
      }
    }
    this.spreadsheetMessage = this.spreadsheetMatches.length
      ? `Found ${this.spreadsheetMatches.length} matching cell(s) across the workbook.`
      : `No matches found for “${searchTerm}”.`;
    if (fromVoice) {
      this.voiceSearchText = searchTerm;
      this.voiceSearchResultCount = this.spreadsheetMatches.length;
      this.voiceSearchMessage = this.spreadsheetMessage;
      this.announceVoiceSearchResult(this.spreadsheetMessage);
    }
    if (this.fileId) {
      this.dashboardService.recordDocumentSearch({ fileID: this.fileId, searchTerm, searchType: 'Excel', resultCount: this.spreadsheetMatches.length })
        .subscribe({ error: error => console.warn('Excel search analytics could not be recorded:', error) });
    }
    if (this.spreadsheetMatches.length) this.navigateExcelMatch(1);
  }

  private navigateExcelMatch(direction: 1 | -1): void {
    if (!this.spreadsheetMatches.length) return;
    this.spreadsheetMatchIndex = this.spreadsheetMatchIndex < 0 ? 0
      : (this.spreadsheetMatchIndex + direction + this.spreadsheetMatches.length) % this.spreadsheetMatches.length;
    const match = this.spreadsheetMatches[this.spreadsheetMatchIndex];
    if (match.sheet !== this.activeWorksheet) { this.activeWorksheet = match.sheet; this.renderWorksheet(); }
    this.selectExcelCell(match.row, match.column);
    const cellAddress = XLSX.utils.encode_cell({ r: match.row, c: match.column });
    const sheetReference = `'${match.sheet.replace(/'/g, "''")}'!${cellAddress}`;
    try { this.excelEditorControl?.select(sheetReference); } catch (error) {
      console.warn('The active Excel editor could not navigate to the voice-search match:', error);
    }
    this.pendingExcelScroll = true;
  }

  ngAfterViewChecked(): void {
    if (!this.pendingExcelScroll) return;
    this.pendingExcelScroll = false;
    const match = this.spreadsheetMatches[this.spreadsheetMatchIndex];
    if (!match) return;
    document.getElementById(this.excelCellId(match.row, match.column))
      ?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }

  /** Start/stop voice input for the currently open PDF or Excel workbook. */
  startVoiceSearch(): void {
    if (this.isVoiceListening) {
      this.stopVoiceSearch();
      return;
    }

    if (this.isLoading || (!this.isPdf && !this.isExcel)) {
      this.voiceSearchMessage = 'Open a PDF or Excel document before starting voice search.';
      return;
    }

    if (this.isPdf && !this.pdfViewerReady) {
      this.voiceSearchMessage = 'The PDF is still loading. Please try again when its pages are visible.';
      return;
    }
    if (this.isExcel && !this.workbook) {
      this.voiceSearchMessage = 'The Excel workbook is not ready yet.';
      return;
    }

    const browserWindow = window as any;
    const SpeechRecognitionCtor = browserWindow.SpeechRecognition || browserWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      this.voiceSearchMessage = 'Voice search is not supported in this browser. Use Chrome or Edge.';
      return;
    }

    try {
      this.speechRecognition = new SpeechRecognitionCtor();
      this.speechRecognition.lang = 'en-IN';
      this.speechRecognition.continuous = false;
      this.speechRecognition.interimResults = false;
      this.speechRecognition.maxAlternatives = 1;

      this.speechRecognition.onstart = () => this.ngZone.run(() => {
        if (this.voiceStatusAutoHideTimer) {
          clearTimeout(this.voiceStatusAutoHideTimer);
          this.voiceStatusAutoHideTimer = null;
        }
        this.isVoiceListening = true;
        this.isVoicePdfSearchPending = false;
        this.voiceSearchResultCount = null;
        this.voiceSearchMessage = 'Listening… Say what to find, or try “next page”, “previous page”, or “go to page 3”.';
      });

      this.speechRecognition.onresult = (event: any) => this.ngZone.run(() => {
        // Read the final recognition result explicitly. Some browsers can emit
        // more than one result entry during a single recognition session.
        this.isVoiceListening = false;
        const results = event?.results;
        const resultIndex = Number.isInteger(event?.resultIndex) ? event.resultIndex : 0;
        const result = results?.[resultIndex] || results?.[results.length - 1];
        const transcript = String(result?.[0]?.transcript || '').trim();
        if (!transcript) {
          this.voiceSearchMessage = 'I couldn’t recognize your request. Please speak clearly and try again.';
          return;
        }

        // Show exactly what the browser recognized so voice-search failures
        // can be distinguished from workbook matching failures.
        this.voiceSearchMessage = `Heard “${transcript}”. Searching the document…`;
        const command = transcript.toLocaleLowerCase().trim();
        if (/^(next|next match)$/.test(command)) {
          this.nextVoiceMatch();
          return;
        }
        if (/^(previous|previous match|back)$/.test(command)) {
          this.previousVoiceMatch();
          return;
        }
        if (/^(clear|clear search|remove highlights)$/.test(command)) {
          this.clearVoiceSearch();
          return;
        }

        // Page navigation commands are handled locally. Questions about document
        // meaning require the separate AI/RAG backend integration.
        if (this.handleVoiceNavigationCommand(command)) {
          return;
        }

        // Strip common spoken request prefixes while retaining the search phrase.
        const searchTerm = transcript
          .replace(/^\s*(please\s+)?(?:(?:can you|could you)\s+)?/i, '')
          .replace(/^(?:find|search(?:ing)?(?:\s+for)?|look\s+for|locate)(?:\s+me)?\s+/i, '')
          .replace(/[.!?]+\s*$/, '')
          .trim();

        if (!searchTerm) {
          this.voiceSearchMessage = 'Please say the word or phrase you want to find in this document.';
          return;
        }

        this.searchDocumentText(searchTerm);
      });

      this.speechRecognition.onnomatch = () => this.ngZone.run(() => {
        this.isVoiceListening = false;
        this.voiceSearchMessage = 'I heard speech but could not identify the words. Please try again.';
      });

      this.speechRecognition.onerror = (event: any) => this.ngZone.run(() => {
        this.isVoiceListening = false;
        const error = event?.error;
        this.voiceSearchMessage = error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone permission was denied. Allow microphone access in your browser.'
          : error === 'no-speech'
            ? 'No speech was detected. Please try again and speak after the listening indicator appears.'
            : `Voice search failed${error ? `: ${error}` : '.'}`;
        if (error === 'no-speech') this.scheduleVoiceStatusAutoHide(5000);
      });

      this.speechRecognition.onend = () => this.ngZone.run(() => {
        this.isVoiceListening = false;
      });

      this.speechRecognition.start();
    } catch (error) {
      this.isVoiceListening = false;
      console.error('Unable to start voice search:', error);
      this.voiceSearchMessage = 'Unable to start the microphone. Check browser permissions.';
    }
  }

  /** Handles spoken page-navigation commands for the currently open PDF. */
  private handleVoiceNavigationCommand(command: string): boolean {
    if (!this.isPdf) return false;
    const currentPage = Number(this.pdfPage || 1);
    const pageCount = Number(this.pdfPageCount || 0);
    if (command === 'next page' || command === 'go to next page') {
      this.goToPdfPage(Math.min(pageCount || currentPage + 1, currentPage + 1));
      return true;
    }
    if (command === 'previous page' || command === 'go to previous page') {
      this.goToPdfPage(Math.max(1, currentPage - 1));
      return true;
    }
    const match = command.match(/^go to page (\d+)$/);
    if (match) { this.goToPdfPage(Number(match[1])); return true; }
    return false;
  }

  stopVoiceSearch(): void {
    try {
      this.speechRecognition?.stop();
    } catch {
      // Speech recognition may already have stopped.
    }
    this.isVoiceListening = false;
  }

  private searchDocumentText(searchTerm: string): void {
    this.isVoicePdfSearchPending = this.isPdf;
    this.voiceSearchText = searchTerm;
    if (this.isPdf) this.searchPdfText(searchTerm);
    else if (this.isExcel) {
      this.spreadsheetSearchTerm = searchTerm;
      this.searchExcelText(searchTerm, true);
    }
  }

  private searchPdfText(searchTerm: string): void {
    const term = searchTerm.trim();
    this.pdfFindText = term;
    this.pdfSearchRequestId++;
    if (this.pdfVoiceSearchAnnouncementTimer) clearTimeout(this.pdfVoiceSearchAnnouncementTimer);
    this.voiceSearchResultCount = null;
    this.voiceSearchMatchIndex = -1;
    this.voiceSearchText = term;
    if (!term) { this.clearVoiceSearch(); return; }
    if (!this.pdfViewerReady) { this.voiceSearchMessage = 'PDF search is not ready yet. Try again shortly.'; return; }
    this.startPdfAnnotationSearch(term);
    const found = this.pdfSearchService.find(term, { highlightAll: true, caseSensitive: false, phraseSearch: true } as any);
    if (!found) { this.voiceSearchMessage = 'PDF search is not ready yet. Try again shortly.'; return; }
    this.voiceSearchMessage = `Searching this PDF for “${term}”…`;
    this.voiceSearchResultCount = null;
  }

  /** Manual PDF Find must not activate the voice-assistant status panel. */
  onPdfSearchInput(): void {
    this.isVoicePdfSearchPending = false;
    if (this.pdfVoiceSearchAnnouncementTimer) clearTimeout(this.pdfVoiceSearchAnnouncementTimer);
    const term = this.pdfFindText.trim();
    if (!this.pdfViewerReady) return;
    if (!term) {
      this.pdfSearchService.find('');
      this.clearPdfAnnotationMatches();
      return;
    }

    this.startPdfAnnotationSearch(term);
    this.pdfSearchService.find(term, {
      highlightAll: true,
      caseSensitive: false,
      phraseSearch: true
    } as any);
  }

  /** Receives PDF.js match totals. Announcements are reserved for voice searches. */
  onPdfFindMatchesCount(event: any): void {
    // ngx-extended-pdf-viewer emits { query, current, total, matches, ... }.
    // Ignore stale events from previous searches and manual Find operations.
    this.ngZone.run(() => {
      if (!this.isVoicePdfSearchPending) return;
      const query = String(event?.query ?? '').trim();
      if (query && query.toLocaleLowerCase() !== this.voiceSearchText.trim().toLocaleLowerCase()) return;

      const rawCount = event?.total ?? event?.matchesCount?.total;
      const count = Number(rawCount);
      if (!Number.isFinite(count) || count < 0) return;

      this.voiceSearchResultCount = count;
      if (this.pdfVoiceSearchAnnouncementTimer) clearTimeout(this.pdfVoiceSearchAnnouncementTimer);

      const requestId = this.pdfSearchRequestId;
      // PDF.js emits several progress events. Wait for the final quiet period,
      // then announce and record the settled total once.
      this.pdfVoiceSearchAnnouncementTimer = setTimeout(() => this.ngZone.run(() => {
        if (!this.isVoicePdfSearchPending || requestId !== this.pdfSearchRequestId) return;

        const term = this.voiceSearchText;
        this.voiceSearchResultCount = count;
        if (count === 0) {
          this.voiceSearchMessage = `No search results found for “${term}”.`;
          this.announceVoiceSearchResult(`No search results found for ${term}. Please try another search term.`);
        } else {
          this.voiceSearchMessage = `Found ${count} match${count === 1 ? '' : 'es'} for “${term}”.`;
          this.announceVoiceSearchResult(`Found ${count} match${count === 1 ? '' : 'es'} for ${term}.`);
        }

        if (this.fileId) {
          this.dashboardService.recordDocumentSearch({
            fileID: this.fileId,
            searchTerm: term,
            searchType: 'PDF',
            resultCount: count
          }).subscribe({ error: error => console.warn('PDF search analytics could not be recorded:', error) });
        }
        this.isVoicePdfSearchPending = false;
        this.pdfVoiceSearchAnnouncementTimer = null;
      }), 1000);
    });
  }

  onPdfViewerReady(_event: any): void {
    this.pdfViewerReady = true;
    if (this.pdfFindText.trim()) this.startPdfAnnotationSearch(this.pdfFindText);
  }

  private clearPdfAnnotationMatches(): void {
    this.pdfAnnotationSearchRequestId++;
    this.pdfAnnotationSearchTerm = '';
    this.pdfAnnotationMatches = [];
  }

  /** Include both unsaved PDF.js FreeText editor data and annotations already saved in the PDF. */
  private startPdfAnnotationSearch(searchTerm: string): void {
    const term = searchTerm.trim();
    const requestId = ++this.pdfAnnotationSearchRequestId;
    this.pdfAnnotationSearchTerm = term;
    this.pdfAnnotationMatches = [];
    if (!term) return;

    void this.collectPdfAnnotationMatches(term, requestId);
  }

  private async collectPdfAnnotationMatches(searchTerm: string, requestId: number): Promise<void> {
    const term = searchTerm.toLocaleLowerCase();
    const pdfDocument = this.pdfNotificationService.onPDFJSInitSignal()?.pdfDocument;
    if (!pdfDocument) return;

    const results: Array<{ id: string; pageNumber: number; text: string }> = [];
    const seen = new Set<string>();
    const addMatch = (id: unknown, pageIndex: unknown, textValue: unknown): void => {
      if (typeof textValue !== 'string' || !textValue.trim()) return;
      if (!Number.isInteger(Number(pageIndex))) return;
      const text = textValue.trim();
      if (!text.toLocaleLowerCase().includes(term)) return;
      const pageNumber = Number(pageIndex) + 1;
      if (pageNumber < 1 || pageNumber > Number(pdfDocument.numPages || 0)) return;
      const annotationId = String(id || '');
      const key = annotationId ? pageNumber + ':' + annotationId : pageNumber + ':' + text;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({ id: annotationId, pageNumber, text });
    };

    // Current edits live in annotationStorage and are searchable before the user saves.
    const storedAnnotations = pdfDocument.annotationStorage?.getAll?.() || {};
    for (const [key, rawValue] of Object.entries(storedAnnotations as Record<string, any>)) {
      const annotation = rawValue as any;
      // PDF.js AnnotationEditorType.FREETEXT is 3.
      if (annotation?.annotationType === 3 && annotation?.deleted !== true) {
        addMatch(annotation.id || annotation.annotationElementId || key, annotation.pageIndex, annotation.value);
      }
    }

    // Read the persisted annotation layer too, so previously saved annotations are searchable.
    for (let pageNumber = 1; pageNumber <= Number(pdfDocument.numPages || 0); pageNumber++) {
      if (requestId !== this.pdfAnnotationSearchRequestId) return;
      try {
        const page = await pdfDocument.getPage(pageNumber);
        const annotations = await page.getAnnotations({ intent: 'display' });
        for (const annotation of annotations || []) {
          if (annotation?.subtype === 'FreeText') {
            const contents = typeof annotation.contents === 'string'
              ? annotation.contents
              : annotation.contents?.str;
            addMatch(annotation.id, pageNumber - 1, contents);
          }
        }
      } catch (error) {
        console.warn('Unable to read PDF text annotations on page ' + pageNumber + ':', error);
      }
    }

    this.ngZone.run(() => {
      if (requestId !== this.pdfAnnotationSearchRequestId) return;
      this.pdfAnnotationMatches = results.sort((a, b) => a.pageNumber - b.pageNumber);
    });
  }

  navigateToPdfAnnotation(match: { id: string; pageNumber: number; text: string }): void {
    this.pdfPage = match.pageNumber;
    // PDF.js creates editor elements using its internal editor ID. Fall back to page navigation
    // if the annotation is not currently mounted in the DOM.
    window.setTimeout(() => {
      const editor = match.id
        ? document.getElementById(match.id)
          || document.getElementById('pdfjs_internal_editor_' + match.id)
        : null;
      editor?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }, 250);
  }
  onPdfAnnotationChanged(event: any): void {
    if (this.isReadOnlyPreview || !this.isPdf) return;
    const type = String(event?.type || '');
    if (['added', 'removed', 'moved', 'sizeChanged', 'commit', 'textChanged',
      'colorChanged', 'thicknessChanged', 'opacityChanged', 'fontSizeChanged',
      'bezierPathChanged', 'imageAdded', 'signatureAdded', 'altTextChanged'].includes(type)) {
      this.hasUnsavedPdfAnnotations = true;
      this.pdfAnnotationSaveMessage = 'You have unsaved PDF changes.';
    }
  }

  requestSavePdfAnnotations(): void {
    if (this.isReadOnlyPreview || !this.isPdf || !this.hasUnsavedPdfAnnotations || this.isSavingPdfAnnotations || !this.fileId) return;

    // Check the saved updated-version count before showing the replacement confirmation.
    // The original copy is excluded; users may keep up to four updated copies.
    this.pdfAnnotationSaveMessage = '';
    this.pdfVersionLimitReached = false;
    this.dashboardService.getDocumentVersionHistory(this.fileId).subscribe({
      next: items => {
        const updatedVersionCount = (items || []).filter(version => !version.IsOriginal).length;
        if (updatedVersionCount >= 4) {
          this.pdfVersionLimitReached = true;
          this.pdfAnnotationSaveMessage = "You've reached the 4-updated-version limit. Delete an older updated version from Version History before replacing this document. The original copy is protected.";
        }
        this.showReplacePdfConfirmation = true;
      },
      error: error => {
        this.pdfVersionLimitReached = true;
        this.pdfAnnotationSaveMessage = error?.error?.message || 'Unable to check version history. Please try again before replacing the document.';
        this.showReplacePdfConfirmation = true;
      }
    });
  }

  handlePdfSaveConfirmationAction(): void {
    if (this.isSavingPdfAnnotations) return;
    if (this.pdfVersionLimitReached) {
      this.showReplacePdfConfirmation = false;
      this.pdfVersionLimitReached = false;
      this.pdfAnnotationSaveMessage = '';
      return;
    }
    void this.confirmSavePdfAnnotations();
  }

  async confirmSavePdfAnnotations(): Promise<void> {
    if (!this.fileId || this.isReadOnlyPreview || !this.isPdf || this.isSavingPdfAnnotations) return;
    this.showReplacePdfConfirmation = false;
    this.isSavingPdfAnnotations = true;
    this.pdfAnnotationSaveMessage = 'Preparing edited PDF…';
    try {
      const editedPdf = await this.pdfSearchService.getCurrentDocumentAsBlob();
      if (!editedPdf || editedPdf.size === 0) throw new Error('The viewer returned an empty PDF.');
      const form = new FormData();
      form.append('file', editedPdf, this.fileName?.toLowerCase().endsWith('.pdf') ? this.fileName : 'edited-document.pdf');
      this.dashboardService.replacePdfDocument(this.fileId, form).subscribe({
        next: () => {
          if (this.documentObjectUrl) URL.revokeObjectURL(this.documentObjectUrl);
          this.documentBlob = editedPdf;
          this.documentObjectUrl = URL.createObjectURL(editedPdf);
          this.pdfDocumentPath = this.documentObjectUrl;
          this.hasUnsavedPdfAnnotations = false;
          this.pdfAnnotationSaveMessage = 'Changes saved to the existing document.';
          this.isSavingPdfAnnotations = false;
        },
        error: error => {
          this.isSavingPdfAnnotations = false;
          this.pdfAnnotationSaveMessage = error?.error?.code === 'version_limit_reached'
            ? `You've reached the 5-version limit (the original copy plus 4 updates). To save another edit, open Version History and delete an older updated version first. The original copy is protected and cannot be deleted.`
            : (error?.error?.message || 'Unable to save changes. Your existing document has not been replaced.');
          if (error?.error?.code === 'version_limit_reached') {
            this.pdfVersionLimitReached = true;
            this.showReplacePdfConfirmation = true;
          }
        }
      });
    } catch (error: any) {
      this.isSavingPdfAnnotations = false;
      this.pdfAnnotationSaveMessage = error?.message || 'Unable to prepare the edited PDF.';
    }
  }


  onPdfPageRendered(event: any): void {
    const page = Number(event?.pageNumber || event?.detail?.pageNumber || 0);
    if (page > 0) this.pdfPage = page;
  }

  onPdfPagesLoaded(event: any): void {
    const count = Number(event?.pagesCount || event?.detail?.pagesCount || 0);
    if (count > 0) this.pdfPageCount = count;
    this.pdfViewerReady = true;

    // PDF.js may finish laying out the page after pagesLoaded fires. Reset
    // immediately and again after its layout settles to avoid a brief offset
    // inherited from the previous viewer/document.
    this.pdfPage = 1;
    this.resetPdfScrollPosition();
    window.setTimeout(() => this.resetPdfScrollPosition(), 120);
    window.setTimeout(() => this.resetPdfScrollPosition(), 350);
  }

  private resetPdfScrollPosition(): void {
    window.requestAnimationFrame(() => {
      const viewer = document.querySelector(
        '.file-viewer-container ngx-extended-pdf-viewer #viewerContainer'
      ) as HTMLElement | null;
      if (viewer) {
        viewer.scrollTop = 0;
        viewer.scrollLeft = 0;
        viewer.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      }
    });
  }

  goToPdfPage(value: string | number): void {
    const page = Math.max(1, Math.min(this.pdfPageCount || 1, Number(value) || 1));
    this.pdfPage = page;
  }

  nextVoiceMatch(): void {
    if (this.isExcel) { this.navigateExcelMatch(1); return; }
    if (this.isPdf && this.pdfViewerReady) this.pdfSearchService.findNext();
  }

  previousVoiceMatch(): void {
    if (this.isExcel) { this.navigateExcelMatch(-1); return; }
    if (this.isPdf && this.pdfViewerReady) this.pdfSearchService.findPrevious();
  }

  clearVoiceSearch(): void {
    this.pdfSearchRequestId++;
    this.isVoicePdfSearchPending = false;
    if (this.pdfVoiceSearchAnnouncementTimer) {
      clearTimeout(this.pdfVoiceSearchAnnouncementTimer);
      this.pdfVoiceSearchAnnouncementTimer = null;
    }
    if (this.isPdf && this.pdfViewerReady) this.pdfSearchService.find('');
    this.clearPdfAnnotationMatches();
    this.voiceSearchText = '';
    this.voiceSearchMatches = [];
    this.voiceSearchMatchIndex = -1;
    this.voiceSearchResultCount = null;
    this.pdfFindText = '';
    this.spreadsheetSearchTerm = '';
    this.spreadsheetMatches = [];
    this.spreadsheetMatchIndex = -1;
    this.spreadsheetMessage = '';
    this.voiceSearchMessage = ''; // Hide the voice status panel when search is cleared.
  }

  extractInsights(): void {
    if (!this.fileId || !this.isPdf || this.isExtractingInsights) return;
    this.isExtractingInsights = true;
    this.showInsightsPanel = true;
    this.insightsError = '';
    this.documentInsights = null;

    this.dashboardService.extractDocumentInsights(this.fileId).subscribe({
      next: result => {
        this.documentInsights = result;
        this.isExtractingInsights = false;
      },
      error: error => {
        this.isExtractingInsights = false;
        this.insightsError = error?.error?.message || error?.error || 'Unable to extract insights from this PDF. Please check whether it is password-protected or damaged.';
      }
    });
  }

  goBack() {
    // File viewer Back always returns to its originating department list.
    // The department list's own Back action returns to Enterprise Overview.
    const target = this.returnUrl || (this.departmentId ? `/dashboard/${this.departmentId}` : '/enterprise-selection');
    this.router.navigateByUrl(target);
  }


  openVersionHistory(): void {
    if (!this.fileId) return;
    this.showVersionHistoryDialog = true;
    this.loadVersionHistory();
  }

  loadVersionHistory(): void {
    if (!this.fileId) return;
    this.isLoadingVersionHistory = true;
    this.versionHistoryError = '';
    this.dashboardService.getDocumentVersionHistory(this.fileId).subscribe({
      next: items => { this.versionHistory = items || []; this.isLoadingVersionHistory = false; },
      error: error => {
        this.isLoadingVersionHistory = false;
        this.versionHistoryError = error?.error?.message || 'Unable to load document version history.';
      }
    });
  }

  openHistoricalVersion(version: DocumentVersionHistoryItem): void {
    if (!this.fileId || !version || !version.CanRestore) return;
    if (version.IsCurrent) {
      this.showVersionHistoryDialog = false;
      return;
    }
    if (this.hasUnsavedPdfAnnotations || this.hasUnsavedExcelChanges) {
      this.versionHistoryError = 'Save or discard your current document changes before viewing an older version.';
      return;
    }

    this.versionHistoryError = '';
    this.isLoading = true;
    this.showVersionHistoryDialog = false;
    this.isHistoricalVersionPreview = true;
    this.dashboardService.downloadDocumentVersion(this.fileId, version.VersionNumber).subscribe({
      next: blob => {
        if (!blob || blob.size === 0) {
          this.versionHistoryError = 'This saved version is empty or unavailable.';
          this.isLoading = false;
          return;
        }
        if (this.documentObjectUrl) URL.revokeObjectURL(this.documentObjectUrl);
        this.documentBlob = blob;
        this.documentObjectUrl = URL.createObjectURL(blob);
        this.fileName = String(version.FilePath || this.fileName).split(/[\\/]/).pop() || this.fileName;
        const extension = this.fileName.toLowerCase();
        this.isPdf = extension.endsWith('.pdf');
        this.isExcel = extension.endsWith('.xlsx') || extension.endsWith('.xls');
        this.pdfDocumentPath = this.isPdf ? this.documentObjectUrl : '';
        this.excelEditorBytes = undefined;
        this.workbook = null;
        this.hasDocumentContent = true;
        this.hasUnsavedPdfAnnotations = false;
        this.hasUnsavedExcelChanges = false;
        if (this.isExcel) this.openExcelWorkbook(blob);
        else this.isLoading = false;
      },
      error: error => {
        this.isLoading = false;
        this.isHistoricalVersionPreview = false;
        this.versionHistoryError = error?.error?.message || 'Unable to open this saved version.';
      }
    });
  }

  returnToCurrentVersion(): void {
    if (!this.isHistoricalVersionPreview || this.isLoading) return;
    this.isHistoricalVersionPreview = false;
    this.loadFile();
  }

  requestDeleteVersion(version: DocumentVersionHistoryItem): void {
    if (this.isReadOnlyPreview || this.isDeletingVersion || !version?.CanDelete || version.IsOriginal) return;
    this.pendingDeleteVersion = version;
    this.versionHistoryError = '';
  }

  cancelDeleteVersion(): void {
    if (this.isDeletingVersion) return;
    this.pendingDeleteVersion = null;
  }

  confirmDeleteVersion(): void {
    if (!this.fileId || !this.pendingDeleteVersion || this.isDeletingVersion) return;
    const versionNumber = this.pendingDeleteVersion.VersionNumber;
    this.isDeletingVersion = true;
    this.versionHistoryError = '';
    this.dashboardService.deleteDocumentVersion(this.fileId, versionNumber).subscribe({
      next: result => {
        const promotedCurrentVersion = Number(result?.PromotedVersionNumber || 0) > 0;
        this.pendingDeleteVersion = null;
        this.isDeletingVersion = false;
        if (promotedCurrentVersion) {
          this.showVersionHistoryDialog = false;
          this.isHistoricalVersionPreview = false;
          this.loadFile();
        } else {
          this.loadVersionHistory();
        }
      },
      error: error => {
        this.isDeletingVersion = false;
        this.versionHistoryError = error?.error?.message || 'Unable to delete this saved version.';
      }
    });
  }

  requestRestoreVersion(version: DocumentVersionHistoryItem): void {
    if (this.isReadOnlyPreview || this.isRestoringVersion || !version?.CanRestore || version.IsCurrent) return;
    this.pendingRestoreVersion = version;
    this.versionHistoryError = '';
  }

  cancelRestoreVersion(): void {
    if (this.isRestoringVersion) return;
    this.pendingRestoreVersion = null;
  }

  confirmRestoreVersion(): void {
    if (!this.fileId || !this.pendingRestoreVersion || this.isRestoringVersion) return;
    const versionNumber = this.pendingRestoreVersion.VersionNumber;
    this.isRestoringVersion = true;
    this.versionHistoryError = '';
    this.dashboardService.restoreDocumentVersion(this.fileId, versionNumber).subscribe({
      next: () => {
        this.pendingRestoreVersion = null;
        this.isRestoringVersion = false;
        // Close both the restore confirmation and the version-history window
        // after the server confirms the restore succeeded.
        this.showVersionHistoryDialog = false;
        this.versionHistoryError = '';
        this.loadFile();
      },
      error: error => {
        this.isRestoringVersion = false;
        this.versionHistoryError = error?.error?.message || 'Unable to restore this version. Your current document was not changed.';
      }
    });
  }

  openNotes() {
    if (this.isReadOnlyPreview) return;
    this.showNotesDialog = true;
    this.loadNotes();
  }

  loadNotes() {
    if (!this.fileId) return;
    this.isLoadingNotes = true;
    this.dashboardService.getNotes(this.fileId).subscribe({
      next: (notes) => {
        this.notesList = notes || [];
        // Sort descending by CreateDate
        this.notesList.sort((a, b) => new Date(b.CreateDate).getTime() - new Date(a.CreateDate).getTime());
        this.isLoadingNotes = false;
      },
      error: (err) => {
        console.error('Failed to load notes', err);
        this.isLoadingNotes = false;
      }
    });
  }

  deleteNote(note: FileNote) {
    if (this.isReadOnlyPreview || !note?.CanDelete || !note.FileContentNotesID) return;
    this.notePendingDeletion = note;
    this.deleteNoteError = '';
    this.showDeleteNoteDialog = true;
  }

  cancelDeleteNote() {
    if (this.isDeletingNote) return;
    this.showDeleteNoteDialog = false;
    this.notePendingDeletion = null;
    this.deleteNoteError = '';
  }

  confirmDeleteNote() {
    const note = this.notePendingDeletion;
    if (!note || this.isDeletingNote) return;

    this.isDeletingNote = true;
    this.deleteNoteError = '';
    this.dashboardService.deleteNote(note.FileContentNotesID).subscribe({
      next: () => {
        this.notesList = this.notesList.filter(x => x.FileContentNotesID !== note.FileContentNotesID);
        this.isDeletingNote = false;
        this.showDeleteNoteDialog = false;
        this.notePendingDeletion = null;
      },
      error: (err) => {
        console.error('Failed to delete note', err);
        this.isDeletingNote = false;
        this.deleteNoteError = err?.status === 403
          ? 'You do not have permission to delete this note.'
          : 'We could not delete this note. Please try again.';
      }
    });
  }

  saveNote() {
    if (this.isReadOnlyPreview || !this.newNoteText.trim() || !this.fileId) return;

    this.isSavingNote = true;
    const payload = {
      fileContentNotesID: 0,
      fileContentID: this.fileId,
      fileNotes: this.newNoteText.trim(),
      createDate: new Date().toISOString()
    };

    this.dashboardService.addNote(payload).subscribe({
      next: () => {
        this.newNoteText = '';
        this.isSavingNote = false;
        this.loadNotes(); // Reload notes after saving
      },
      error: (err) => {
        console.error('Failed to save note', err);
        this.isSavingNote = false;
      }
    });
  }

  downloadFile() {
    if (this.isReadOnlyPreview || !this.fileId || !this.hasDocumentContent) return;
    if (!this.fileId || !this.hasDocumentContent) return;
    this.dashboardService.downloadFileContent(this.fileId).subscribe({
      next: (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = this.fileName || 'download';
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => console.error('Failed to download document', err)
    });
  }

  printFile(): void {
    if (this.isReadOnlyPreview || !this.hasDocumentContent) return;

    if (this.fileId) {
      this.dashboardService.recordDocumentPrint(this.fileId).subscribe({
        error: err => console.warn('Unable to record document print audit event.', err)
      });
    }

    if (this.isPdf) {
      // Use the PDF.js print pipeline. The Angular component instance does
      // not expose a Syncfusion-style print() method.
      if (!this.pdfViewerReady) {
        this.voiceSearchMessage = 'The PDF is still loading. Please try printing again when it is ready.';
        return;
      }
      this.pdfSearchService.print();
      return;
    }

    if (this.isExcel && this.workbook && this.activeWorksheet) {
      const sheet = this.workbook.Sheets[this.activeWorksheet];
      if (!sheet) return;

      // Print only the active worksheet, not the surrounding DocFlexly page.
      const popup = window.open('', '_blank');
      if (!popup) {
        this.spreadsheetMessage = 'Please allow pop-ups to print this worksheet.';
        return;
      }
      popup.opener = null;

      const tableHtml = XLSX.utils.sheet_to_html(sheet, { editable: false });
      popup.document.open();
      popup.document.write(`<!doctype html>
<html>
<head>
  <title>${this.escapePrintText(this.fileName)} - ${this.escapePrintText(this.activeWorksheet)}</title>
  <meta charset="utf-8">
  <style>
    @page { size: landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { width: 100%; margin: 0; padding: 0; }
    body { font: 10px Arial, sans-serif; color: #1f2937; }
    h1 { font-size: 14px; margin: 0 0 8px; }
    table { border-collapse: collapse; width: 100%; table-layout: auto; }
    td, th { border: 1px solid #cbd5e1; padding: 3px 5px; vertical-align: top; overflow-wrap: anywhere; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    @media screen { body { max-width: 100%; } }
    @media print {
      body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      table { width: 100% !important; }
    }
  </style>
</head>
<body>
  <h1>${this.escapePrintText(this.fileName)} — ${this.escapePrintText(this.activeWorksheet)}</h1>
  ${tableHtml}
  <script>window.addEventListener('load', function () { window.focus(); window.print(); });</script>
</body>
</html>`);
      popup.document.close();
      return;
    }

    this.spreadsheetMessage = 'This file type does not support printing from the viewer.';
  }

  private escapePrintText(value: string): string {
    const entities: Record<string, string> = {
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    };
    return String(value || '').replace(/[&<>"']/g, char => entities[char]);
  }
}