import { Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

type ScanFilter = 'color' | 'gray' | 'bw';

@Component({
  selector: 'app-document-scanner',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './document-scanner.component.html',
  styleUrl: './document-scanner.component.scss'
})
export class DocumentScannerComponent implements OnDestroy {
  @Output() pdfReady = new EventEmitter<File>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('previewCanvas') previewCanvasRef?: ElementRef<HTMLCanvasElement>;

  pages: HTMLCanvasElement[] = [];
  filter: ScanFilter = 'color';
  cameraError = '';
  isStartingCamera = false;
  isGeneratingPdf = false;
  stream: MediaStream | null = null;
  editingPageIndex: number | null = null;
  cropStart: { x: number; y: number } | null = null;
  cropEnd: { x: number; y: number } | null = null;
  isSelectingCrop = false;

  get editingPage(): HTMLCanvasElement | null {
    return this.editingPageIndex === null ? null : (this.pages[this.editingPageIndex] ?? null);
  }

  get cropSelectionStyle(): Record<string, string> {
    if (!this.cropStart || !this.cropEnd) return { display: 'none' };
    const left = Math.min(this.cropStart.x, this.cropEnd.x) * 100;
    const top = Math.min(this.cropStart.y, this.cropEnd.y) * 100;
    const width = Math.abs(this.cropEnd.x - this.cropStart.x) * 100;
    const height = Math.abs(this.cropEnd.y - this.cropStart.y) * 100;
    return { left: left + '%', top: top + '%', width: width + '%', height: height + '%' };
  }

  async ngAfterViewInit(): Promise<void> {
    await this.startCamera();
  }

  ngOnDestroy(): void { this.stopCamera(); }

  async startCamera(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.cameraError = 'Camera access is unavailable in this browser. Use Upload photo instead.';
      return;
    }
    this.isStartingCamera = true;
    this.cameraError = '';
    try {
      this.stopCamera();
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      const video = this.videoRef?.nativeElement;
      if (video) {
        video.srcObject = this.stream;
        await video.play();
      }
    } catch (error: any) {
      this.cameraError = error?.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access or use Upload photo.'
        : 'Unable to start the camera. Use Upload photo instead.';
    } finally {
      this.isStartingCamera = false;
    }
  }

  stopCamera(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    const video = this.videoRef?.nativeElement;
    if (video) video.srcObject = null;
  }

  capturePage(): void {
    const video = this.videoRef?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    this.applyFilter(canvas);
    this.pages = [...this.pages, canvas];
  }

  async addPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const image = await this.loadImage(file);
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) continue;
      context.drawImage(image, 0, 0);
      this.applyFilter(canvas);
      this.pages = [...this.pages, canvas];
    }
    input.value = '';
  }

  private loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image.')); };
      image.src = url;
    });
  }

  setFilter(value: ScanFilter): void {
    this.filter = value;
    // Re-rendering from original pixels would be required to switch filters losslessly.
    // Keep each capture's original source and apply the selected filter on capture.
  }

  private applyFilter(canvas: HTMLCanvasElement): void {
    if (this.filter === 'color') return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const gray = Math.round(0.299 * image.data[i] + 0.587 * image.data[i + 1] + 0.114 * image.data[i + 2]);
      const value = this.filter === 'bw' ? (gray > 165 ? 255 : 0) : gray;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
    }
    context.putImageData(image, 0, 0);
  }

  editPage(index: number): void {
    if (index < 0 || index >= this.pages.length) return;
    this.editingPageIndex = index;
    this.resetCropSelection();
  }

  closePageEditor(): void {
    this.editingPageIndex = null;
    this.resetCropSelection();
  }

  rotatePage(index: number, direction: -1 | 1): void {
    const source = this.pages[index];
    if (!source) return;
    const rotated = document.createElement('canvas');
    rotated.width = source.height;
    rotated.height = source.width;
    const context = rotated.getContext('2d');
    if (!context) return;
    context.translate(rotated.width / 2, rotated.height / 2);
    context.rotate(direction * Math.PI / 2);
    context.drawImage(source, -source.width / 2, -source.height / 2);
    this.replacePage(index, rotated);
  }

  onCropPointerDown(event: PointerEvent): void {
    const point = this.getCropPoint(event);
    if (!point) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.cropStart = point;
    this.cropEnd = point;
    this.isSelectingCrop = true;
  }

  onCropPointerMove(event: PointerEvent): void {
    if (!this.isSelectingCrop) return;
    this.cropEnd = this.getCropPoint(event);
  }

  onCropPointerUp(event: PointerEvent): void {
    if (!this.isSelectingCrop) return;
    this.cropEnd = this.getCropPoint(event);
    this.isSelectingCrop = false;
  }

  applyCrop(): void {
    const source = this.editingPage;
    if (!source || !this.cropStart || !this.cropEnd) return;
    const left = Math.round(Math.min(this.cropStart.x, this.cropEnd.x) * source.width);
    const top = Math.round(Math.min(this.cropStart.y, this.cropEnd.y) * source.height);
    const width = Math.round(Math.abs(this.cropEnd.x - this.cropStart.x) * source.width);
    const height = Math.round(Math.abs(this.cropEnd.y - this.cropStart.y) * source.height);
    if (width < 20 || height < 20) {
      this.cameraError = 'Select a larger crop area before applying.';
      return;
    }
    const cropped = document.createElement('canvas');
    cropped.width = width;
    cropped.height = height;
    const context = cropped.getContext('2d');
    if (!context) return;
    context.drawImage(source, left, top, width, height, 0, 0, width, height);
    this.replacePage(this.editingPageIndex!, cropped);
    this.resetCropSelection();
    this.editingPageIndex = null;
    this.cameraError = '';
  }

  resetCropSelection(): void {
    this.cropStart = null;
    this.cropEnd = null;
    this.isSelectingCrop = false;
  }

  private getCropPoint(event: PointerEvent): { x: number; y: number } {
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
    };
  }

  private replacePage(index: number, page: HTMLCanvasElement): void {
    this.pages = this.pages.map((current, i) => i === index ? page : current);
  }

  removePage(index: number): void {
    this.pages = this.pages.filter((_, i) => i !== index);
    if (this.editingPageIndex === index) this.closePageEditor();
    else if (this.editingPageIndex !== null && this.editingPageIndex > index) this.editingPageIndex--;
  }
  movePage(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= this.pages.length) return;
    const copy = [...this.pages];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    this.pages = copy;
  }

  async createPdf(): Promise<void> {
    if (!this.pages.length || this.isGeneratingPdf) return;
    this.isGeneratingPdf = true;
    try {
      const blob = await this.buildPdf(this.pages);
      const stamp = new Date().toISOString().slice(0, 10);
      this.pdfReady.emit(new File([blob], `scanned-document-${stamp}.pdf`, { type: 'application/pdf' }));
    } catch (error) {
      this.cameraError = 'Could not create the PDF. Please try again.';
    } finally {
      this.isGeneratingPdf = false;
    }
  }

  private async buildPdf(pages: HTMLCanvasElement[]): Promise<Blob> {
    const encoder = new TextEncoder();
    const chunks: Uint8Array[] = [];
    let length = 0;

    // A PDF reader expects the file header before the first indirect object.
    // Include a binary comment so readers treat the following stream data as binary.
    const pdfHeader = encoder.encode('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
    chunks.push(pdfHeader);
    length += pdfHeader.length;
    const offsets: number[] = [0];
    const append = (value: Uint8Array | string): void => {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      chunks.push(bytes); length += bytes.length;
    };
    const object = (id: number, body: string | Uint8Array): void => {
      offsets[id] = length;
      append(`${id} 0 obj\n`);
      append(body);
      append('\nendobj\n');
    };
    const pageIds = pages.map((_, i) => 3 + i * 3);
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] >>`);
    for (let i = 0; i < pages.length; i++) {
      const canvas = pages[i];
      const jpeg = await this.canvasJpeg(canvas);
      const pageId = 3 + i * 3, contentId = pageId + 1, imageId = pageId + 2;
      const portrait = canvas.width <= canvas.height;
      const pageW = portrait ? 595.28 : 841.89;
      const pageH = portrait ? 841.89 : 595.28;
      const scale = Math.min(pageW / canvas.width, pageH / canvas.height);
      const drawW = canvas.width * scale, drawH = canvas.height * scale;
      const x = (pageW - drawW) / 2, y = (pageH - drawH) / 2;
      object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
      const stream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ`;
      object(contentId, `<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);
      offsets[imageId] = length;
      append(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
      append(jpeg); append('\nendstream\nendobj\n');
    }
    const xrefOffset = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (let id = 1; id < offsets.length; id++) append(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  private canvasJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
    return new Promise((resolve, reject) => canvas.toBlob(async blob => {
      if (!blob) { reject(new Error('Image encoding failed.')); return; }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/jpeg', 0.92));
  }

  cancel(): void { this.closed.emit(); }
}
