import { Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

type ScanFilter = 'color' | 'gray' | 'bw';
type ScanPoint = { x: number; y: number };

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
  editorMode: 'crop' | 'perspective' = 'crop';
  perspectiveCorners: ScanPoint[] = [];
  activeCornerIndex: number | null = null;
  isDetectingEdges = false;
  isMobileCameraMode = false;
  private editingOriginal: HTMLCanvasElement | null = null;
  zoomScale = 1;
  zoomTranslateX = 0;
  zoomTranslateY = 0;
  private cropPointers = new Map<number, { x: number; y: number }>();
  private pinchStartDistance = 0;
  private pinchStartScale = 1;
  private panStart = { x: 0, y: 0 };
  private panOrigin = { x: 0, y: 0 };
  private isPanningCrop = false;
  private activeCropHandle: number | null = null;

  get isMobileEditorMode(): boolean {
    return this.editingPageIndex !== null && window.matchMedia('(max-width: 760px)').matches;
  }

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
    this.isMobileCameraMode = window.matchMedia('(max-width: 760px)').matches;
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
        if (window.matchMedia('(max-width: 760px)').matches) this.isMobileCameraMode = true;
      }
    } catch (error: any) {
      this.cameraError = error?.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access or use Upload photo.'
        : 'Unable to start the camera. Use Upload photo instead.';
    } finally {
      this.isStartingCamera = false;
    }
  }


  async scanAnotherPage(): Promise<void> {
    this.cameraError = '';
    this.isMobileCameraMode = true;
    await this.startCamera();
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
    if (window.matchMedia('(max-width: 760px)').matches) {
      this.isMobileCameraMode = false;
      this.stopCamera();
      this.editPage(this.pages.length - 1);
    }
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
    if (window.matchMedia('(max-width: 760px)').matches && files.length) {
      this.isMobileCameraMode = false;
      this.stopCamera();
    }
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
    this.editingOriginal = this.cloneCanvas(this.pages[index]);
    this.editorMode = 'crop';
    this.resetCropSelection();
    this.resetPerspectiveCorners();
    this.resetCropZoom();
  }

  closePageEditor(): void {
    this.editingPageIndex = null;
    this.editingOriginal = null;
    this.resetCropSelection();
    this.resetCropZoom();
    this.editorMode = 'crop';
    this.resetPerspectiveCorners();
  }


  saveMobileEdit(): void {
    this.editingOriginal = null;
    this.closePageEditor();
  }

  revertMobileEdit(): void {
    if (this.editingPageIndex === null || !this.editingOriginal) return;
    this.replacePage(this.editingPageIndex, this.cloneCanvas(this.editingOriginal));
    this.editingOriginal = this.cloneCanvas(this.editingOriginal);
    this.resetCropSelection();
    this.resetPerspectiveCorners();
    this.editorMode = 'crop';
  }

  private cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    copy.getContext('2d')?.drawImage(source, 0, 0);
    return copy;
  }

  setEditorMode(mode: 'crop' | 'perspective'): void {
    this.editorMode = mode;
    this.resetCropSelection();
    this.resetPerspectiveCorners();
  }

  get perspectivePolygonPoints(): string {
    return this.perspectiveCorners
      .map(point => `${point.x * 100},${point.y * 100}`)
      .join(' ');
  }

  resetPerspectiveCorners(): void {
    this.perspectiveCorners = [
      { x: .05, y: .05 }, { x: .95, y: .05 },
      { x: .95, y: .95 }, { x: .05, y: .95 }
    ];
    this.activeCornerIndex = null;
  }

  detectDocumentEdges(): void {
    const source = this.editingPage;
    if (!source || this.isDetectingEdges) return;

    this.isDetectingEdges = true;
    this.cameraError = '';
    try {
      // Work on a small grayscale copy so detection remains responsive on phones.
      const maxSide = 520;
      const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
      const width = Math.max(32, Math.round(source.width * scale));
      const height = Math.max(32, Math.round(source.height * scale));
      const sample = document.createElement('canvas');
      sample.width = width;
      sample.height = height;
      const sampleContext = sample.getContext('2d', { willReadFrequently: true });
      if (!sampleContext) throw new Error('Canvas is unavailable.');
      sampleContext.drawImage(source, 0, 0, width, height);
      const pixels = sampleContext.getImageData(0, 0, width, height).data;
      const gray = new Uint8Array(width * height);
      for (let i = 0; i < gray.length; i++) {
        const p = i * 4;
        gray[i] = Math.round(.299 * pixels[p] + .587 * pixels[p + 1] + .114 * pixels[p + 2]);
      }

      const candidates: { x: number; y: number; score: number }[] = [];
      let maxGradient = 0;
      const gradients: { x: number; y: number; score: number }[] = [];
      for (let y = 2; y < height - 2; y += 1) {
        for (let x = 2; x < width - 2; x += 1) {
          // Sobel edge strength.
          const i = y * width + x;
          const gx = -gray[i-width-1] + gray[i-width+1] - 2*gray[i-1] + 2*gray[i+1]
            - gray[i+width-1] + gray[i+width+1];
          const gy = -gray[i-width-1] - 2*gray[i-width] - gray[i-width+1]
            + gray[i+width-1] + 2*gray[i+width] + gray[i+width+1];
          const score = Math.hypot(gx, gy);
          if (score > maxGradient) maxGradient = score;
          gradients.push({ x, y, score });
        }
      }

      const threshold = Math.max(55, maxGradient * .16);
      const marginX = width * .035;
      const marginY = height * .035;
      for (const point of gradients) {
        if (point.score < threshold || point.x < marginX || point.x > width - marginX
          || point.y < marginY || point.y > height - marginY) continue;
        candidates.push(point);
      }
      if (candidates.length < 20) throw new Error('Document edges were not clear enough.');

      const extrema = {
        tl: candidates.reduce((a, b) => (a.x + a.y < b.x + b.y ? a : b)),
        tr: candidates.reduce((a, b) => (a.x - a.y > b.x - b.y ? a : b)),
        br: candidates.reduce((a, b) => (a.x + a.y > b.x + b.y ? a : b)),
        bl: candidates.reduce((a, b) => (a.x - a.y < b.x - b.y ? a : b))
      };
      const detected = [extrema.tl, extrema.tr, extrema.br, extrema.bl].map(point => ({
        x: point.x / width,
        y: point.y / height
      }));

      const area = Math.abs(detected.reduce((sum, point, index) => {
        const next = detected[(index + 1) % detected.length];
        return sum + point.x * next.y - next.x * point.y;
      }, 0)) / 2;
      if (area < .12) throw new Error('Could not identify a large document boundary.');

      this.perspectiveCorners = detected;
      this.editorMode = 'perspective';
    } catch {
      this.cameraError = 'Could not confidently detect the document edges. Adjust the four corners manually.';
    } finally {
      this.isDetectingEdges = false;
    }
  }

  beginCornerDrag(index: number, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.activeCornerIndex = index;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  moveCorner(event: PointerEvent): void {
    if (this.activeCornerIndex === null) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const next = [...this.perspectiveCorners];
    next[this.activeCornerIndex] = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    };
    this.perspectiveCorners = next;
  }

  endCornerDrag(): void { this.activeCornerIndex = null; }

  applyPerspectiveCorrection(): void {
    const source = this.editingPage;
    if (!source || this.perspectiveCorners.length !== 4) return;
    const [tl, tr, br, bl] = this.perspectiveCorners;
    const pts = [tl, tr, br, bl];
    const cross = (a: ScanPoint, b: ScanPoint, c: ScanPoint) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    const intersects = (a: ScanPoint,b: ScanPoint,c: ScanPoint,d: ScanPoint) =>
      cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0;
    if (intersects(tl,tr,br,bl) || intersects(tr,br,bl,tl)) {
      this.cameraError = 'Adjust the corners so they follow the document outline.';
      return;
    }
    const dist = (a: ScanPoint,b: ScanPoint) => Math.hypot((a.x-b.x)*source.width,(a.y-b.y)*source.height);
    const ow = Math.max(1, Math.round((dist(tl,tr)+dist(bl,br))/2));
    const oh = Math.max(1, Math.round((dist(tl,bl)+dist(tr,br))/2));
    const scale = Math.min(1, 2200/Math.max(ow,oh));
    const w = Math.max(1,Math.round(ow*scale)), h = Math.max(1,Math.round(oh*scale));
    const from = [[0,0],[w-1,0],[w-1,h-1],[0,h-1]];
    const to = pts.map(p => [p.x*(source.width-1),p.y*(source.height-1)]);
    const m = this.getHomography(from,to);
    const src = source.getContext('2d')?.getImageData(0,0,source.width,source.height);
    if (!m || !src) { this.cameraError='Could not process this perspective selection.'; return; }
    const canvas=document.createElement('canvas'); canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d'); if(!ctx) return;
    const out=ctx.createImageData(w,h), d=out.data, s=src.data;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const z=m[6]*x+m[7]*y+1;
      if(Math.abs(z)<1e-8) continue;
      const sx=(m[0]*x+m[1]*y+m[2])/z, sy=(m[3]*x+m[4]*y+m[5])/z;
      if(sx<0||sy<0||sx>source.width-1||sy>source.height-1) continue;
      const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(source.width-1,x0+1),y1=Math.min(source.height-1,y0+1);
      const fx=sx-x0,fy=sy-y0,k=(y*w+x)*4;
      for(let c=0;c<4;c++){
        const a=s[(y0*source.width+x0)*4+c],b=s[(y0*source.width+x1)*4+c];
        const q=s[(y1*source.width+x0)*4+c],r=s[(y1*source.width+x1)*4+c];
        d[k+c]=(a*(1-fx)+b*fx)*(1-fy)+(q*(1-fx)+r*fx)*fy;
      }
    }
    ctx.putImageData(out,0,0);
    this.replacePage(this.editingPageIndex!,canvas);
    this.cameraError='';
    this.closePageEditor();
  }

  private getHomography(from: number[][], to: number[][]): number[] | null {
    const a: number[][]=[];
    for(let i=0;i<4;i++){
      const x=from[i][0],y=from[i][1],u=to[i][0],v=to[i][1];
      a.push([x,y,1,0,0,0,-u*x,-u*y,u]);
      a.push([0,0,0,x,y,1,-v*x,-v*y,v]);
    }
    for(let c=0;c<8;c++){
      let p=c;
      for(let r=c+1;r<8;r++) if(Math.abs(a[r][c])>Math.abs(a[p][c])) p=r;
      if(Math.abs(a[p][c])<1e-10) return null;
      [a[c],a[p]]=[a[p],a[c]];
      const div=a[c][c]; for(let j=c;j<9;j++) a[c][j]/=div;
      for(let r=0;r<8;r++) if(r!==c){const factor=a[r][c];for(let j=c;j<9;j++)a[r][j]-=factor*a[c][j];}
    }
    return a.map(row=>row[8]);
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
    if (this.editorMode !== 'crop') return;
    event.preventDefault();
    const stage = event.currentTarget as HTMLElement;
    stage.setPointerCapture(event.pointerId);
    this.cropPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.cropPointers.size === 2) {
      this.isSelectingCrop = false;
      this.isPanningCrop = false;
      const points = [...this.cropPointers.values()];
      this.pinchStartDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      this.pinchStartScale = this.zoomScale;
      return;
    }

    if (this.zoomScale > 1.01 && this.cropStart && this.cropEnd) {
      this.isPanningCrop = true;
      this.panStart = { x: event.clientX, y: event.clientY };
      this.panOrigin = { x: this.zoomTranslateX, y: this.zoomTranslateY };
      return;
    }
    const point = this.getCropPoint(event);
    if (!point) return;
    this.cropStart = point;
    this.cropEnd = point;
    this.isSelectingCrop = true;
  }

  onCropPointerMove(event: PointerEvent): void {
    if (this.cropPointers.has(event.pointerId)) {
      this.cropPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (this.cropPointers.size >= 2) {
      const points = [...this.cropPointers.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (this.pinchStartDistance > 0) {
        this.zoomScale = Math.max(1, Math.min(4, this.pinchStartScale * distance / this.pinchStartDistance));
      }
      return;
    }
    if (this.isPanningCrop) {
      this.zoomTranslateX = this.panOrigin.x + event.clientX - this.panStart.x;
      this.zoomTranslateY = this.panOrigin.y + event.clientY - this.panStart.y;
      return;
    }
    if (this.activeCropHandle !== null) {
      const point = this.getCropPoint(event);
      if (!point || !this.cropStart || !this.cropEnd) return;
      const start = { ...this.cropStart }, end = { ...this.cropEnd };
      const handle = this.activeCropHandle;
      if (handle === 0 || handle === 3) start.x = point.x; else end.x = point.x;
      if (handle === 0 || handle === 1) start.y = point.y; else end.y = point.y;
      this.cropStart = start; this.cropEnd = end;
      return;
    }
    if (this.isSelectingCrop) this.cropEnd = this.getCropPoint(event);
  }

  onCropPointerUp(event: PointerEvent): void {
    if (this.cropPointers.has(event.pointerId)) this.cropPointers.delete(event.pointerId);
    if (this.cropPointers.size < 2) this.pinchStartDistance = 0;
    this.isPanningCrop = false;
    this.activeCropHandle = null;
    if (this.isSelectingCrop && this.cropPointers.size === 0) {
      this.cropEnd = this.getCropPoint(event);
      this.isSelectingCrop = false;
    }
  }

  beginCropHandle(index: number, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.activeCropHandle = index;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  resetCropZoom(): void {
    this.zoomScale = 1;
    this.zoomTranslateX = 0;
    this.zoomTranslateY = 0;
    this.cropPointers.clear();
    this.pinchStartDistance = 0;
    this.isPanningCrop = false;
  }

  zoomCropBy(amount: number): void {
    this.zoomScale = Math.max(1, Math.min(4, this.zoomScale + amount));
    if (this.zoomScale === 1) {
      this.zoomTranslateX = 0;
      this.zoomTranslateY = 0;
    }
  }

  get cropContentTransform(): string {
    return `translate(${this.zoomTranslateX}px, ${this.zoomTranslateY}px) scale(${this.zoomScale})`;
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
    if (this.isMobileEditorMode) {
      this.cameraError = '';
      return;
    }
    this.editingPageIndex = null;
    this.editingOriginal = null;
    this.cameraError = '';
  }

  resetCropSelection(): void {
    this.cropStart = null;
    this.cropEnd = null;
    this.isSelectingCrop = false;
  }

  private getCropPoint(event: PointerEvent): { x: number; y: number } {
    const stage = event.currentTarget as HTMLElement;
    const image = stage.querySelector('img');
    const bounds = (image ?? stage).getBoundingClientRect();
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
