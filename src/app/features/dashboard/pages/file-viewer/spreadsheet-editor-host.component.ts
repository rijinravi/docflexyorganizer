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
import { mountEditorSurface, type EditorBinding } from 'xlsx-angular-viewer';

/**
 * Angular host for the framework-neutral spreadsheet surface.
 *
 * Using mountEditorSurface avoids importing the package's Angular component
 * declaration, whose published .d.ts omits Angular's static component metadata.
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
      min-height: 480px;
      overflow: hidden;
    }

    .xlsx-editor-surface {
      display: flex;
      flex: 1 1 0%;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 480px;
      overflow: hidden;
    }

    /* xlsx-editor is a custom element; custom elements are inline by default.
       Its internal .xve-frame uses the host's height, so give it a real block
       formatting context and a definite minimum height. */
    .xlsx-editor-surface xlsx-editor {
      display: block;
      flex: 1 1 0%;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 480px;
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

  @ViewChild('surfaceHost', { static: true })
  private surfaceHost!: ElementRef<HTMLElement>;

  private binding?: EditorBinding;
  private viewInitialized = false;

  ngAfterViewInit(): void {
    this.viewInitialized = true;

    // mountEditorSurface initially forwards its options before appending the
    // custom element to the host. Loading bytes in that first update can run
    // before the element is connected, and the binding intentionally swallows
    // that initial load rejection. Mount without bytes, then load after mount.
    const options = this.createOptions();
    const initialBytes = options.bytes;
    options.bytes = undefined;

    this.binding = mountEditorSurface(this.surfaceHost.nativeElement, options);
    this.configureConditionalScrollbars();

    if (initialBytes) {
      void this.binding.load(initialBytes, this.fileName).then(() => {
        // DocFlexly opens workbooks on the first worksheet consistently,
        // rather than inheriting an accidental last-sheet selection.
        this.binding?.setActiveSheet(0);
        // The editor can initially focus the workbook's detected used range,
        // which paints a large blue selection on first render. Start with a
        // normal single-cell selection instead.
        this.binding?.select('A1');
      }).catch(error => {
        this.workbookError.emit(
          error instanceof Error ? error : new Error(String(error))
        );
      });
    }
  }

  ngOnChanges(_changes: SimpleChanges): void {
    if (this.viewInitialized) {
      this.binding?.update(this.createOptions());
    }
  }

  ngOnDestroy(): void {
    this.binding?.destroy();
    this.binding = undefined;
  }

  save(): Promise<Blob> {
    if (!this.binding) {
      return Promise.reject(new Error('The spreadsheet editor is not ready.'));
    }
    return this.binding.save();
  }

  markClean(): void {
    this.binding?.markClean();
  }

  select(reference: string): void {
    this.binding?.select(reference);
  }

  setActiveSheet(index: number): void {
    this.binding?.setActiveSheet(index);
  }

  /**
   * Keep both worksheet scroll axes available, but only show a scrollbar
   * when the worksheet content actually exceeds the visible grid viewport.
   * The editor renders its grid inside its own Shadow DOM, so these styles
   * must be installed there rather than in the Angular component stylesheet.
   */
  private configureConditionalScrollbars(): void {
    const editor = this.surfaceHost.nativeElement.querySelector('xlsx-editor');
    const shadowRoot = editor?.shadowRoot;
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

      .xg-scroller::-webkit-scrollbar {
        width: 12px;
        height: 12px;
      }

      .xg-scroller::-webkit-scrollbar-track {
        background: #e8edf2;
      }

      .xg-scroller::-webkit-scrollbar-thumb {
        min-width: 28px;
        min-height: 28px;
        border: 3px solid #e8edf2;
        border-radius: 8px;
        background: #8b98a5;
      }

      .xg-scroller::-webkit-scrollbar-thumb:hover {
        background: #64748b;
      }

      .xg-scroller::-webkit-scrollbar-corner {
        background: #e8edf2;
      }
    `;
    shadowRoot.appendChild(style);
  }

  private createOptions() {
    return {
      bytes: this.bytes,
      fileName: this.fileName,
      readOnly: this.readOnly,
      canEdit: !this.readOnly,
      // Keep the built-in Excel ribbon and formula bar visible so users can
      // enter formulas (for example =SUM(A1:A10)) and use the editor's
      // calculation engine. Formula results recalculate as workbook values change.
      showToolbar: true,
      showFormulaBar: true,
      theme: 'light' as const,
      onDirtyChange: (dirty: boolean) => this.dirtyChange.emit(dirty),
      onWorkbookWarning: (warnings: string[]) => this.workbookWarning.emit(warnings),
      onWorkbookError: (error: Error) => this.workbookError.emit(error)
    };
  }
}
