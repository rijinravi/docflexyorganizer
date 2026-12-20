import { Component, OnInit, OnDestroy, inject, ViewEncapsulation, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { AuthService } from '../../../../services/auth.service';
import { DashboardService, FileContentDataResponse, FileNote, Department, DocumentInsightsResponse } from '../../../../services/dashboard.service';
import { PdfViewerModule, LinkAnnotationService, BookmarkViewService, MagnificationService, ThumbnailViewService, ToolbarService, NavigationService, TextSearchService, TextSelectionService, PrintService as PdfPrintService, AnnotationService, FormFieldsService, FormDesignerService, PdfViewerComponent as EjsPdfViewerComponent } from '@syncfusion/ej2-angular-pdfviewer';
import { ToolbarSettingsModel } from '@syncfusion/ej2-pdfviewer';
import { SpreadsheetModule, SpreadsheetComponent } from '@syncfusion/ej2-angular-spreadsheet';

@Component({
  selector: 'app-file-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, DialogModule, ButtonModule, TextareaModule, PdfViewerModule, SpreadsheetModule],
  providers: [
    LinkAnnotationService, BookmarkViewService, MagnificationService, ThumbnailViewService, ToolbarService, NavigationService,
    TextSearchService, TextSelectionService, PdfPrintService, AnnotationService, FormFieldsService, FormDesignerService
  ],
  templateUrl: './file-viewer.component.html',
  styleUrl: './file-viewer.component.scss',
  encapsulation: ViewEncapsulation.None
})
export class FileViewerComponent implements OnInit, OnDestroy {
  @ViewChild('pdfviewer') public pdfViewerControl?: EjsPdfViewerComponent;
  @ViewChild('spreadsheet') public spreadsheetControl?: SpreadsheetComponent;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private dashboardService = inject(DashboardService);

  enterpriseName = '';
  departmentName = '';
  departmentId: number | null = null;
  fileId: number | null = null;
  private returnUrl: string | null = null;
  fileName = '';

  isPdf = false;
  isExcel = false;

  /** A team-member preview must never expose document mutation or export actions. */
  get isReadOnlyPreview(): boolean {
    return this.authService.isViewAsSession();
  }

  pdfDocumentPath: string = '';
  base64Data: string = ''; // Legacy helper only; normal viewing uses Blob URLs.
  hasDocumentContent = false; // Enables actions after the document Blob has loaded.
  private documentObjectUrl: string | null = null;
  private documentBlob: Blob | null = null;

  toolbarSettings: ToolbarSettingsModel = {
    showTooltip: true,
    toolbarItems: [
      'OpenOption',
      'PageNavigationTool',
      'MagnificationTool',
      'PanTool',
      'SelectionTool',
      'UndoRedoTool',
      'CommentTool',
      'SubmitForm'
    ]
  };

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
  // Prevent an older asynchronous PDF search from replacing a newer result.
  private pdfSearchRequestId = 0;
  private announceVoiceSearchResult(message: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }


  // Notes Dialog
  showNotesDialog = false;
  notesList: FileNote[] = [];
  newNoteText = '';
  isSavingNote = false;
  isLoadingNotes = false;


  spreadsheetOpenUrl = 'https://document.syncfusion.com/web-services/spreadsheet-editor/api/spreadsheet/open';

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
    if (this.isReadOnlyPreview) {
      this.toolbarSettings = {
        ...this.toolbarSettings,
        toolbarItems: ['PageNavigationTool', 'MagnificationTool', 'PanTool', 'SelectionTool']
      };
    }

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
    this.isLoading = true;
    this.documentBlob = null;
    this.hasDocumentContent = false;
    this.base64Data = '';
    this.pdfDocumentPath = '';
    this.isPdf = false;
    this.isExcel = false;
    this.spreadsheetOpenStarted = false;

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
            this.isLoading = false;
            if (this.isExcel) this.tryOpenSpreadsheet();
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

  convertBase64ToFileExcel(base64Str: string, fileName: string): File {

  const byteCharacters = atob(base64Str);
  const byteNumbers = new Array(byteCharacters.length);

  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }

  const byteArray = new Uint8Array(byteNumbers);

  const blob = new Blob([byteArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  return new File(
    [blob],
    fileName,
    {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }
  );
}

  convertBase64ToFile(base64Str: string, fileName: string): File {
    const byteCharacters = atob(base64Str);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    return new File([blob], fileName, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }


onSpreadsheetCreated(): void {
  // The Spreadsheet can be created before the document download completes.
  // tryOpenSpreadsheet() is also called when the Blob arrives, so neither
  // lifecycle ordering can leave the viewer blank.
  this.tryOpenSpreadsheet();
}

private tryOpenSpreadsheet(): void {
  if (!this.isExcel || !this.spreadsheetControl || !this.documentBlob || this.spreadsheetOpenStarted) {
    return;
  }

  const fileName = this.fileName || 'document.xlsx';
  const lowerName = fileName.toLowerCase();

  // Preserve the real file type. The client-side Syncfusion importer supports
  // XLSX; legacy XLS requires a server-side import service.
  const mimeType = lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')
    ? 'application/vnd.ms-excel'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  try {
    const fileObj = new File([this.documentBlob], fileName, {
      type: mimeType,
      lastModified: Date.now()
    });

    this.spreadsheetOpenStarted = true;
    this.spreadsheetControl.open({ file: fileObj });
  } catch (error) {
    this.spreadsheetOpenStarted = false;
    console.error('Error opening Excel workbook in Syncfusion Spreadsheet:', error);
  }
}

onSpreadsheetOpenComplete(): void {
  if (!this.spreadsheetControl) {
    return;
  }

  setTimeout(() => {
    this.spreadsheetControl?.goTo('A1');
  }, 100);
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

    if (this.isPdf && !this.pdfViewerControl) {
      this.voiceSearchMessage = 'The PDF viewer is not ready yet.';
      return;
    }
    if (this.isExcel && !this.spreadsheetControl) {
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

      this.speechRecognition.onstart = () => {
        this.isVoiceListening = true;
        this.voiceSearchMessage = 'Listening… Say what to find, or try “next page”, “previous page”, or “go to page 3”.';
      };

      this.speechRecognition.onresult = (event: any) => {
        const transcript = String(event?.results?.[0]?.[0]?.transcript || '').trim();
        if (!transcript) {
          this.voiceSearchMessage = 'I couldn’t recognize your request. Please speak clearly and try again.';
          return;
        }

        const command = transcript.toLowerCase().trim();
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

        const searchTerm = transcript.replace(
          /^(please\s+)?(find|search\s+for|look\s+for|locate)\s+/i,
          ''
        ).trim();

        if (!searchTerm) {
          this.voiceSearchMessage = 'Please tell me the text or information you want to find in this document.';
          return;
        }

        this.searchDocumentText(searchTerm);
      };

      this.speechRecognition.onerror = (event: any) => {
        this.isVoiceListening = false;
        const error = event?.error;
        this.voiceSearchMessage = error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone permission was denied. Allow microphone access in your browser.'
          : error === 'no-speech'
            ? 'No speech was detected. Click the microphone and try again.'
            : `Voice search failed${error ? `: ${error}` : '.'}`;
      };

      this.speechRecognition.onend = () => {
        this.isVoiceListening = false;
      };

      this.speechRecognition.start();
    } catch (error) {
      this.isVoiceListening = false;
      console.error('Unable to start voice search:', error);
      this.voiceSearchMessage = 'Unable to start the microphone. Check browser permissions.';
    }
  }

  /** Handles spoken page-navigation commands for the currently open PDF. */
  private handleVoiceNavigationCommand(command: string): boolean {
    if (!this.isPdf || !this.pdfViewerControl) {
      if (/^(next page|previous page|go to page \d+)$/.test(command)) {
        this.voiceSearchMessage = 'Page navigation by voice is currently available for PDF documents.';
        this.announceVoiceSearchResult(this.voiceSearchMessage);
        return true;
      }
      return false;
    }

    const viewer = this.pdfViewerControl as any;
    const currentPage = Number(viewer.currentPageNumber || 1);
    const pageCount = Number(viewer.pageCount || 0);

    if (/^(next page|go to next page)$/.test(command)) {
      if (pageCount && currentPage >= pageCount) {
        this.voiceSearchMessage = 'You are already on the last page.';
      } else {
        viewer.navigation?.goToPage(currentPage + 1);
        this.voiceSearchMessage = `Moved to page ${currentPage + 1}.`;
      }
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return true;
    }

    if (/^(previous page|go to previous page|back one page)$/.test(command)) {
      if (currentPage <= 1) {
        this.voiceSearchMessage = 'You are already on the first page.';
      } else {
        viewer.navigation?.goToPage(currentPage - 1);
        this.voiceSearchMessage = `Moved to page ${currentPage - 1}.`;
      }
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return true;
    }

    const pageMatch = command.match(/^(?:go to |open |show )?page (\d+)$/);
    if (pageMatch) {
      const requestedPage = Number(pageMatch[1]);
      if (!Number.isInteger(requestedPage) || requestedPage < 1 || (pageCount > 0 && requestedPage > pageCount)) {
        this.voiceSearchMessage = pageCount
          ? `Please choose a page between 1 and ${pageCount}.`
          : 'That page number is not available.';
      } else {
        viewer.navigation?.goToPage(requestedPage);
        this.voiceSearchMessage = `Moved to page ${requestedPage}.`;
      }
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return true;
    }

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
    this.voiceSearchText = searchTerm;
    this.voiceSearchMatchIndex = -1;
    this.voiceSearchResultCount = null;

    if (this.isPdf) {
      this.searchPdfText(searchTerm);
      return;
    }
    if (this.isExcel) {
      this.searchExcelText(searchTerm);
    }
  }
  private searchPdfText(searchTerm: string): void {
    const component = this.pdfViewerControl as any;
    if (!component) {
      this.voiceSearchMessage = 'The PDF viewer is not ready yet.';
      return;
    }

    const requestId = ++this.pdfSearchRequestId;
    this.voiceSearchResultCount = null;
    this.voiceSearchMessage = `Searching this PDF for “${searchTerm}”…`;

    // Angular's Syncfusion wrapper exposes the TextSearch service as
    // component.textSearch. The EJ2 instance may expose the same module
    // through textSearchModule.
    const viewer = component.ej2Instances || component;
    const textSearch = component.textSearch || viewer.textSearch || viewer.textSearchModule;

    try {
      // Keep Syncfusion's native highlighting and Previous/Next navigation.
      if (typeof textSearch?.searchText === 'function') {
        textSearch.searchText(searchTerm, false);
      } else if (typeof viewer.textSearchModule?.searchText === 'function') {
        viewer.textSearchModule.searchText(searchTerm, false);
      }

      // findTextAsync returns one SearchResultModel per page containing
      // a `bounds` array. Each bound represents one occurrence. Counting
      // result.length counts pages, not matches, and undercounts repeated
      // words on the same page.
      const findTextAsync =
        component.textSearch?.findTextAsync?.bind(component.textSearch) ||
        viewer.textSearchModule?.findTextAsync?.bind(viewer.textSearchModule) ||
        viewer.textSearch?.findTextAsync?.bind(viewer.textSearch);

      if (typeof findTextAsync !== 'function') {
        console.error('Syncfusion findTextAsync is unavailable.', {
          component, viewer, textSearch
        });
        this.voiceSearchMessage = 'PDF search count is unavailable. Please check the Syncfusion PDF Viewer configuration.';
        this.announceVoiceSearchResult(this.voiceSearchMessage);
        return;
      }

      Promise.resolve(findTextAsync(searchTerm, false))
        .then((results: any) => {
          if (requestId !== this.pdfSearchRequestId) return;

          let count: number | null = null;

          // Documented Syncfusion shape: SearchResultModel[] where each
          // item represents a page and item.bounds contains every match
          // occurrence found on that page.
          if (Array.isArray(results)) {
            if (results.length === 0) {
              count = 0;
            } else if (results.every((item: any) => item && Array.isArray(item.bounds))) {
              count = results.reduce(
                (total: number, pageResult: any) => total + pageResult.bounds.length,
                0
              );
            } else if (results.every((item: any) => item && typeof item === 'object' && item.bounds == null)) {
              // Do not mistake one result per page for one result per match.
              console.warn('Syncfusion returned SearchResultModel entries without bounds:', results);
            }
          } else if (results && typeof results === 'object') {
            // Compatibility for versions returning a keyed collection.
            const groupedResults = Object.values(results);
            if (groupedResults.every((item: any) => Array.isArray(item))) {
              count = groupedResults.reduce((total: number, pageOrTermResults: any) => {
                return total + pageOrTermResults.reduce((pageTotal: number, entry: any) => {
                  if (Array.isArray(entry?.bounds)) return pageTotal + entry.bounds.length;
                  if (Array.isArray(entry)) return pageTotal + entry.length;
                  return pageTotal;
                }, 0);
              }, 0);
            }
          }

          console.debug('PDF text search result count', {
            searchTerm,
            rawResults: results,
            totalOccurrences: count
          });

          if (count === null) {
            this.voiceSearchResultCount = null;
            this.voiceSearchMessage = 'Search completed, but the PDF viewer returned an unsupported result format.';
            this.announceVoiceSearchResult(this.voiceSearchMessage);
            return;
          }

          this.voiceSearchResultCount = count;
          if (this.fileId) {
            this.dashboardService.recordDocumentSearch({
              fileID: this.fileId,
              searchTerm,
              searchType: 'PDF',
              resultCount: count
            }).subscribe({ error: error => console.warn('PDF search analytics could not be recorded:', error) });
          }
          if (count === 0) {
            this.voiceSearchMessage = `No search results found for “${searchTerm}”.`;
            this.announceVoiceSearchResult(`No search results found for ${searchTerm}. Please try another search term.`);
          } else {
            this.voiceSearchMessage = `Found ${count} match${count === 1 ? '' : 'es'} for “${searchTerm}”.`;
            this.announceVoiceSearchResult(`Found ${count} match${count === 1 ? '' : 'es'} for ${searchTerm}.`);
          }
        })
        .catch((error: any) => {
          if (requestId !== this.pdfSearchRequestId) return;
          console.error('Syncfusion findTextAsync failed:', error);
          this.voiceSearchResultCount = null;
          this.voiceSearchMessage = 'Could not count PDF search results. Please try again.';
          this.announceVoiceSearchResult(this.voiceSearchMessage);
        });
    } catch (error) {
      console.error('PDF text search failed:', error);
      this.voiceSearchResultCount = null;
      this.voiceSearchMessage = 'Could not search this PDF. Scanned image-only PDFs may require OCR.';
      this.announceVoiceSearchResult(this.voiceSearchMessage);
    }
  }


  private searchExcelText(searchTerm: string): void {
    const spreadsheet = this.spreadsheetControl as any;
    if (!spreadsheet) {
      this.voiceSearchResultCount = null;
      this.voiceSearchMessage = 'The Excel workbook is not ready yet.';
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return;
    }

    this.voiceSearchResultCount = null;
    this.voiceSearchMatches = [];
    this.voiceSearchMatchIndex = -1;
    this.voiceSearchMessage = `Searching this workbook for “${searchTerm}”…`;

    try {
      // Syncfusion findAll returns the addresses of matching cells. Workbook
      // mode searches every worksheet, not just the active worksheet.
      const rawMatches = spreadsheet.findAll(searchTerm, 'Workbook', false, false);
      this.voiceSearchMatches = Array.isArray(rawMatches)
        ? rawMatches.filter((address: unknown) => typeof address === 'string' && address.trim().length > 0)
        : [];

      // This count represents matching cell locations returned by Syncfusion.
      // It is not a count of repeated occurrences inside one individual cell.
      this.voiceSearchResultCount = this.voiceSearchMatches.length;
      if (this.fileId) {
        this.dashboardService.recordDocumentSearch({
          fileID: this.fileId,
          searchTerm,
          searchType: 'Excel',
          resultCount: this.voiceSearchResultCount
        }).subscribe({ error: error => console.warn('Excel search analytics could not be recorded:', error) });
      }

      if (this.voiceSearchResultCount === 0) {
        this.voiceSearchMessage = `No search results found for “${searchTerm}” in this workbook.`;
        this.announceVoiceSearchResult(
          `No search results found for ${searchTerm} in this workbook. Please try a different search term.`
        );
        return;
      }

      this.voiceSearchMatchIndex = 0;
      this.findExcelMatch('Next');
      this.voiceSearchMessage = `Found ${this.voiceSearchResultCount} match${this.voiceSearchResultCount === 1 ? '' : 'es'} for “${searchTerm}” across the workbook.`;
      this.announceVoiceSearchResult(
        `Found ${this.voiceSearchResultCount} match${this.voiceSearchResultCount === 1 ? '' : 'es'} for ${searchTerm} across the workbook.`
      );
    } catch (error) {
      console.error('Excel workbook search failed:', error);
      this.voiceSearchMatches = [];
      this.voiceSearchResultCount = null;
      this.voiceSearchMatchIndex = -1;
      this.voiceSearchMessage = 'Could not search this workbook. Please try again.';
      this.announceVoiceSearchResult(this.voiceSearchMessage);
    }
  }

  private findExcelMatch(direction: 'Next' | 'Previous'): void {
    const spreadsheet = this.spreadsheetControl as any;
    if (!spreadsheet || !this.voiceSearchText) return;

    try {
      // Syncfusion's native find operation selects the matching cell and
      // highlights the matched text within that cell. Workbook mode includes
      // every worksheet, not only the active sheet.
      spreadsheet.find({
        value: this.voiceSearchText,
        mode: 'Workbook',
        findOpt: direction,
        isCSen: false,
        isEMatch: false,
        searchBy: 'Row',
        showDialog: false,
        isAction: true
      });
    } catch (error) {
      console.error('Could not navigate to Excel search match:', error);
    }
  }

  nextVoiceMatch(): void {
    if (this.isExcel) {
      if (!this.voiceSearchMatches.length) return;
      this.voiceSearchMatchIndex = (this.voiceSearchMatchIndex + 1) % this.voiceSearchMatches.length;
      this.findExcelMatch('Next');
      this.voiceSearchMessage = `Match ${this.voiceSearchMatchIndex + 1} of ${this.voiceSearchMatches.length}.`;
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return;
    }
    try {
      this.pdfViewerControl?.textSearch.searchNext();
      this.voiceSearchMessage = 'Moved to the next PDF match.';
    } catch (error) {
      console.error('Could not navigate to next PDF match:', error);
    }
  }

  previousVoiceMatch(): void {
    if (this.isExcel) {
      if (!this.voiceSearchMatches.length) return;
      this.voiceSearchMatchIndex = (this.voiceSearchMatchIndex - 1 + this.voiceSearchMatches.length) % this.voiceSearchMatches.length;
      this.findExcelMatch('Previous');
      this.voiceSearchMessage = `Match ${this.voiceSearchMatchIndex + 1} of ${this.voiceSearchMatches.length}.`;
      this.announceVoiceSearchResult(this.voiceSearchMessage);
      return;
    }
    try {
      this.pdfViewerControl?.textSearch.searchPrevious();
      this.voiceSearchMessage = 'Moved to the previous PDF match.';
    } catch (error) {
      console.error('Could not navigate to previous PDF match:', error);
    }
  }

  clearVoiceSearch(): void {
    this.pdfSearchRequestId++;
    if (this.isPdf) {
      try {
        this.pdfViewerControl?.textSearch.cancelTextSearch();
      } catch (error) {
        console.error('Could not clear PDF search:', error);
      }
    }
    this.voiceSearchText = '';
    this.voiceSearchMatches = [];
    this.voiceSearchMatchIndex = -1;
    this.voiceSearchResultCount = null;
    this.voiceSearchMessage = 'Search cleared.';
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

  printFile() {
    if (this.isReadOnlyPreview || !this.hasDocumentContent) return;
    if (!this.hasDocumentContent) return;
    if (this.isPdf && this.pdfViewerControl) {
      this.pdfViewerControl.print.print();
    } else {
      // Basic print for non-pdf or fallback
      window.print();
    }
  }
}