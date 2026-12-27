import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { defineXlsxEditor } from 'xlsx-angular-viewer';

type XlsxEditorElement = HTMLElement & {
  bytes?: Uint8Array | ArrayBuffer;
  fileName: string;
  readOnly: boolean;
  theme: 'light' | 'dark' | 'auto';
  showToolbar: boolean;
  showFormulaBar: boolean;
  hiddenActions: string[];
  customization: {
    capabilities: Record<string, boolean>;
    options: { defaults: Record<string, boolean> };
  };
  load(bytes: Uint8Array | ArrayBuffer, fileName?: string): Promise<void>;
  save(): Promise<Blob>;
  markClean(): void;
  select(reference: string): void;
  setActiveSheet(index: number): void;
};

/**
 * Hosts the full xlsx-angular-viewer editor.
 *
 * The previous mountEditorSurface API intentionally renders only the grid.
 * The full <xlsx-editor> element is required for the Excel ribbon, formula
 * bar, native worksheet tabs, and built-in formula/calculation workflows.
 */
@Component({
  selector: 'app-spreadsheet-editor-host',
  standalone: true,
  template: '<div #surfaceHost class="xlsx-editor-surface"></div>',
  styles: [`
    :host {
      display: flex;
      flex: 1 1 0%;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .xlsx-editor-surface {
      display: flex;
      flex: 1 1 0%;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .xlsx-editor-surface xlsx-editor {
      display: block;
      flex: 1 1 0%;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
    }
  `]
})
export class SpreadsheetEditorHostComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() bytes?: Uint8Array | ArrayBuffer;
  @Input() fileName = 'Workbook.xlsx';
  @Input() readOnly = false;

  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() workbookWarning = new EventEmitter<string[]>();
  @Output() workbookError = new EventEmitter<Error>();
  @Output() sheetChange = new EventEmitter<{ index: number; name: string }>();

  @ViewChild('surfaceHost', { static: true })
  private surfaceHost!: ElementRef<HTMLElement>;

  private editor?: XlsxEditorElement;
  private viewInitialized = false;
  private destroyed = false;
  private lastLoadedBytes?: Uint8Array | ArrayBuffer;
  private themeObserver?: MutationObserver;

  ngAfterViewInit(): void {
    this.viewInitialized = true;

    // Register and mount the package's complete editor, not its grid-only
    // surface. This provides the ribbon, formula bar and native sheet tabs.
    defineXlsxEditor();
    const editor = document.createElement('xlsx-editor') as unknown as XlsxEditorElement;
    editor.fileName = this.fileName;
    editor.readOnly = this.readOnly;
    // Inherit the application-wide Office theme from data-office-theme.
    editor.theme = 'auto';
    editor.showToolbar = true;
    editor.showFormulaBar = true;

    // Keep the ribbon tabs available but start with its command panel collapsed.
    // Remove the built-in title-bar controls that duplicate DocFlexly actions.
    // These are application capabilities, not ribbon actions: disabling them
    // removes their commands from the title bar, command search, and menus.
    // DocFlexly owns persistence through its separate Save Changes action.
    // Capabilities remove these actions from every UI surface, including
    // the title bar and the "Tell me" command search. The custom type uses a
    // string-keyed map because the package's capability type is broader than
    // the minimal two-key type exposed by some installed declarations.
    editor.hiddenActions = [
      'close',
      'file.save',
      'file.share',
      'review.show-comments'
    ];
    editor.customization = {
      capabilities: {
        save: false,
        share: false,
        comment: false,
        find: false
      },
      options: {
        defaults: {}
      }
    };

    editor.addEventListener('dirty-change', event => {
      this.dirtyChange.emit(Boolean((event as CustomEvent<boolean>).detail));
    });
    editor.addEventListener('workbook-warning', event => {
      const warnings = (event as CustomEvent<string[]>).detail;
      this.workbookWarning.emit(Array.isArray(warnings) ? warnings : []);
    });
    editor.addEventListener('workbook-error', event => {
      const detail = (event as CustomEvent<unknown>).detail;
      this.workbookError.emit(detail instanceof Error ? detail : new Error(String(detail || 'Unable to open this workbook.')));
    });
    editor.addEventListener('sheet-change', event => {
      const detail = (event as CustomEvent<{ index: number; name: string }>).detail;
      if (detail && Number.isInteger(detail.index) && typeof detail.name === 'string') {
        this.sheetChange.emit(detail);
      }
    });

    this.editor = editor;
    this.surfaceHost.nativeElement.appendChild(editor);
    this.observeApplicationTheme();

    if (this.bytes) {
      void this.loadWorkbook(this.bytes);
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.viewInitialized || !this.editor) return;

    if (changes['readOnly']) {
      this.editor.readOnly = this.readOnly;
    }
    if (changes['fileName']) {
      this.editor.fileName = this.fileName;
    }
    if (changes['bytes'] && this.bytes && this.bytes !== this.lastLoadedBytes) {
      void this.loadWorkbook(this.bytes);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.themeObserver?.disconnect();
    this.themeObserver = undefined;
    this.editor?.remove();
    this.editor = undefined;
  }


  /** Keep the spreadsheet editor synchronized with DocFlexly's theme toggle. */
  private isDarkTheme(): boolean {
    return document.documentElement.classList.contains('dark') ||
      localStorage.getItem('theme') === 'dark';
  }

  private observeApplicationTheme(): void {
    this.themeObserver?.disconnect();
    this.themeObserver = new MutationObserver(() => {
      if (this.editor) {
        this.editor.theme = 'auto';
      }
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-office-theme']
    });
  }

  private async loadWorkbook(bytes: Uint8Array | ArrayBuffer): Promise<void> {
    if (!this.editor) return;
    this.lastLoadedBytes = bytes;
    try {
      await this.editor.load(bytes, this.fileName);
      if (this.destroyed || !this.editor) return;

      // Start consistently on the first worksheet and at cell A1.
      this.editor.setActiveSheet(0);
      this.editor.select('A1');
      this.configureConditionalScrollbars();
      this.hideUnwantedExcelChrome();
      this.collapseRibbonByDefault();
    } catch (error) {
      if (!this.destroyed) {
        this.workbookError.emit(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }

  save(): Promise<Blob> {
    if (!this.editor) {
      return Promise.reject(new Error('The spreadsheet editor is not ready.'));
    }
    return this.editor.save();
  }

  markClean(): void {
    this.editor?.markClean();
  }

  select(reference: string): void {
    this.editor?.select(reference);
  }

  setActiveSheet(index: number): void {
    this.editor?.setActiveSheet(index);
  }

  /** Hide the package title-bar search and app mark without removing the ribbon. */
  private hideUnwantedExcelChrome(): void {
    const root = this.editor?.shadowRoot;
    if (!root) return;

    const titleBar = root.querySelector('office-ui-title-bar') as (HTMLElement & {
      shadowRoot?: ShadowRoot;
    }) | null;
    const titleRoot = titleBar?.shadowRoot;
    if (!titleRoot || titleRoot.querySelector('#docflexly-titlebar-cleanup')) return;

    const style = document.createElement('style');
    style.id = 'docflexly-titlebar-cleanup';
    style.textContent = `
      .search,
      .mark {
        display: none !important;
      }
    `;
    titleRoot.appendChild(style);
  }

  /**
   * Start with the Excel ribbon panels collapsed while keeping the tab row
   * and formula bar visible. The native ribbon supports this attribute and
   * opens a tab's commands as a temporary peek when the user selects it.
   */
  private collapseRibbonByDefault(): void {
    const ribbon = this.editor?.shadowRoot?.querySelector('office-ui-ribbon');
    if (!ribbon) return;
    ribbon.setAttribute('collapsed', '');
  }

  /** Keep worksheet scrollbars available inside the editor's Shadow DOM. */
  private configureConditionalScrollbars(): void {
    const shadowRoot = this.editor?.shadowRoot;
    if (!shadowRoot || shadowRoot.querySelector('#docflexly-scrollbar-style')) return;

    const style = document.createElement('style');
    style.id = 'docflexly-scrollbar-style';
    style.textContent = `
      .xg-scroller {
        overflow: auto !important;
        scrollbar-width: auto;
        scrollbar-color: #8b98a5 #e8edf2;
        overscroll-behavior: contain;
      }
      .xg-scroller::-webkit-scrollbar { width: 12px; height: 12px; }
      .xg-scroller::-webkit-scrollbar-track { background: #e8edf2; }
      .xg-scroller::-webkit-scrollbar-thumb {
        min-width: 28px;
        min-height: 28px;
        border: 3px solid #e8edf2;
        border-radius: 8px;
        background: #8b98a5;
      }
      .xg-scroller::-webkit-scrollbar-thumb:hover { background: #64748b; }
      .xg-scroller::-webkit-scrollbar-corner { background: #e8edf2; }
    `;
    shadowRoot.appendChild(style);
  }
}
