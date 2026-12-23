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

    if (initialBytes) {
      void this.binding.load(initialBytes, this.fileName).catch(error => {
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

  private createOptions() {
    return {
      bytes: this.bytes,
      fileName: this.fileName,
      readOnly: this.readOnly,
      canEdit: !this.readOnly,
      theme: 'light' as const,
      onDirtyChange: (dirty: boolean) => this.dirtyChange.emit(dirty),
      onWorkbookWarning: (warnings: string[]) => this.workbookWarning.emit(warnings),
      onWorkbookError: (error: Error) => this.workbookError.emit(error)
    };
  }
}
