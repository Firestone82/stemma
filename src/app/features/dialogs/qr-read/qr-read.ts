import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { pixelsOf, readQrImage, readQrPixels } from '../../../core/services/qr-read';
import { ToastService } from '../../../core/services/toast';
import { I18n } from '../../../i18n/i18n';
import { UiState } from '../../../state/ui-state';
import { Icon } from '../../../shared/icon/icon';
import { PrintRoute } from '../../print-studio/print-route';

/** How often a camera's picture is searched for a code. */
const SCAN_MS = 250;

/**
 * Reads the QR code on a print's page of settings, from a picture (chosen, dropped or pasted) or from the camera,
 * and opens the print it names (PrintRoute.openLink).
 */
@Component({
  selector: 'stemma-qr-read',
  imports: [Icon],
  templateUrl: './qr-read.html',
  styleUrl: './qr-read.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:paste)': 'onPaste($event)' },
})
export class QrRead {
  private readonly route = inject(PrintRoute);
  private readonly toast = inject(ToastService);
  protected readonly t = inject(I18n).t;
  private readonly ui = inject(UiState);

  protected readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  /** What went wrong with the last picture, or the camera; null when nothing did. */
  protected readonly problem = signal<'none' | 'notPrint' | 'camera' | null>(null);
  protected readonly reading = signal(false);
  protected readonly filming = signal(false);
  protected readonly canFilm = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  protected readonly dragging = signal(false);

  private stream: MediaStream | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopCamera());
  }

  protected async pick(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.readFile(file);
  }

  protected onPaste(event: ClipboardEvent): void {
    const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    const text = event.clipboardData?.getData('text');
    if (file) {
      event.preventDefault();
      void this.readFile(file);
    } else if (text && !(event.target instanceof HTMLInputElement)) {
      this.found(text);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = [...(event.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (file) void this.readFile(file);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  private async readFile(file: Blob): Promise<void> {
    this.stopCamera();
    this.reading.set(true);
    this.problem.set(null);
    try {
      const text = await readQrImage(file);
      if (text) this.found(text);
      else this.problem.set('none');
    } catch {
      this.problem.set('none');
    } finally {
      this.reading.set(false);
    }
  }

  protected async startCamera(): Promise<void> {
    this.problem.set(null);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      this.problem.set('camera');
      return;
    }
    this.filming.set(true);
    // The video element is drawn once filming is on.
    queueMicrotask(() => void this.play());
  }

  private async play(): Promise<void> {
    const video = this.video()?.nativeElement;
    if (!video || !this.stream) return;
    video.srcObject = this.stream;
    try {
      await video.play();
    } catch {
      // Autoplay of a muted, inline video is allowed; if it is not, the frames are still read below.
    }
    this.scan();
  }

  private scan(): void {
    this.timer = setTimeout(async () => {
      const video = this.video()?.nativeElement;
      if (!this.stream || !video || !this.canvas) return;
      if (video.videoWidth) {
        const pixels = pixelsOf(video, video.videoWidth, video.videoHeight, this.canvas);
        const text = pixels ? await readQrPixels(pixels) : null;
        if (!this.stream) return;
        if (text && this.found(text)) return;
      }
      this.scan();
    }, SCAN_MS);
  }

  protected close(): void {
    this.stopCamera();
    this.ui.dialog.set(null);
  }

  protected stopCamera(): void {
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.filming.set(false);
  }

  /** Opens the print the text names; false (and says so) when it names none. */
  private found(text: string): boolean {
    const outcome = this.route.openLink(text);
    if (outcome === 'invalid') {
      this.problem.set('notPrint');
      return false;
    }
    this.stopCamera();
    if (outcome === 'applied') this.toast.show(this.t('dialog.qrRead.applied'));
    this.close();
    return true;
  }
}
