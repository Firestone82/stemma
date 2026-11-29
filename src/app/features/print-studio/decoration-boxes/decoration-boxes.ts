import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecorationInk, DecorationKind, DecorationPlace, LegendBox } from '../../../core/model/types';
import { drawDecorations, placeDecorations } from '../../../core/poster/decorations';
import { MOTIFS, rootSide } from '../../../core/poster/decoration-motifs';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';

/** An ornament on the page as the preview shows it: where it is kept, with its width and height as shares of the page. */
export type DecorationBox = DecorationPlace & { w: number; h: number };

type Corner = 'nw' | 'ne' | 'sw' | 'se';

/** What each drawing is called. */
export const DECORATION_LABELS: Readonly<Record<DecorationKind, MessageKey>> = {
  bough: 'print.decoration.bough',
  trail: 'print.decoration.trail',
  sprig: 'print.decoration.sprig',
  fern: 'print.decoration.fern',
  meadow: 'print.decoration.meadow',
  garland: 'print.decoration.garland',
  laurel: 'print.decoration.laurel',
  spray: 'print.decoration.spray',
};

/** How near the border (as a share of the page's shorter side) an ornament that can grow out of it is put onto it. */
const ROOT_SNAP = 0.025;
/** The smallest and the biggest an ornament can be made, as a share of the page's shorter side. */
const MIN_SIZE = 0.03;
const MAX_SIZE = 0.8;

/**
 * The ornaments of a page in the print studio, each in a box over the preview: dragged it moves (onto the border,
 * when it comes near the side it grows from), dragged by a corner it grows or shrinks, a right click opens its menu.
 * Selected with a click, the arrow keys move it and Delete removes it. The drawing on the page moves with the box
 * while it is dragged; when it is let go, the whole list of ornaments is handed on to be kept.
 */
@Component({
  selector: 'stemma-decoration-boxes',
  templateUrl: './decoration-boxes.html',
  styleUrl: './decoration-boxes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorationBoxes {
  protected readonly t = inject(I18n).t;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The ornaments on the page (PosterResult.decorations). */
  readonly items = input<readonly DecorationBox[]>([]);
  /** The line they grow out of (PosterResult.border). */
  readonly border = input<LegendBox | null>(null);
  /** The page's width and height, in any units: an ornament keeps the shape of its drawing. */
  readonly pageWidth = input(0);
  readonly pageHeight = input(0);
  /** The page as shown, whose drawings are moved with their boxes while dragged. */
  readonly page = input<HTMLElement | null>(null);
  /** How strongly the ornaments are drawn (PrintSettings.decorationInk). */
  readonly ink = input<DecorationInk | undefined>(undefined);
  /** An ornament about to be added (the add menu's choice under the pointer): drawn faintly where it would go. */
  readonly ghost = input<DecorationBox | null>(null);
  /** The ornaments as they are to be kept, after one was moved, resized or removed. */
  readonly placed = output<DecorationPlace[]>();
  /** An ornament's menu was asked for (right click): which one, and where. */
  readonly menu = output<{ index: number; x: number; y: number }>();

  protected kindLabel(kind: DecorationKind): string {
    return this.t(DECORATION_LABELS[kind]);
  }

  protected readonly corners: readonly Corner[] = ['nw', 'ne', 'sw', 'se'];
  /** The ornament picked with a click, by its place in the list. */
  protected readonly selected = signal<number | null>(null);
  /** The ornament being dragged, where it is now. */
  private readonly draft = signal<{ index: number; item: DecorationBox } | null>(null);
  private drag: { id: number; index: number; what: 'move' | Corner; x: number; y: number; start: DecorationBox; moved: boolean } | null = null;
  protected readonly dragging = signal(false);
  /** Where the ornament about to be added would go, as shares of the page. */
  protected readonly ghostBox = signal<LegendBox | null>(null);

  protected readonly boxes = computed(() => {
    const draft = this.draft();
    return this.items().map((item, index) => (draft?.index === index ? draft.item : item));
  });

  /** The page's shorter side over its width and over its height: what an ornament's size is measured against. */
  private readonly short = computed(() => {
    const w = this.pageWidth();
    const h = this.pageHeight();
    const s = Math.min(w, h) || 1;
    return { x: s / (w || 1), y: s / (h || 1) };
  });

  constructor() {
    // The ornament about to be added, drawn into the page where it would go, and taken out again.
    effect((onCleanup) => {
      const ghost = this.ghost();
      const svg = this.page()?.querySelector('svg');
      const border = this.border();
      const W = this.pageWidth();
      const H = this.pageHeight();
      if (!ghost || !svg || !W || !H) return;
      const px = border ? { x: border.x * W, y: border.y * H, w: border.w * W, h: border.h * H } : { x: 0, y: 0, w: W, h: H };
      const placed = placeDecorations([ghost], { w: W, h: H }, px);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'pp-decoration-ghost');
      g.innerHTML = drawDecorations(placed, this.ink());
      svg.appendChild(g);
      const at = placed[0];
      this.ghostBox.set({ x: at.x / W, y: at.y / H, w: at.w / W, h: at.h / H });
      onCleanup(() => {
        g.remove();
        this.ghostBox.set(null);
      });
    });
    // The page drawn again (with the ornaments where they were put): the box dragged lets go of its draft.
    effect(() => {
      const items = this.items();
      this.draft.set(null);
      untracked(() => {
        const picked = this.selected();
        if (picked !== null && picked >= items.length) this.selected.set(null);
      });
    });
  }

  /** The ornament's drawing on the page moved to where its box is. */
  private showAt(index: number, item: DecorationBox): void {
    const g = this.page()?.querySelector<SVGGElement>(`g[data-decoration="${index}"]`);
    const W = this.pageWidth();
    const H = this.pageHeight();
    if (!g || !W || !H) return;
    const motif = MOTIFS[item.kind];
    const x = item.x * W;
    const y = item.y * H;
    const h = item.h * H;
    const k = h / motif.h;
    const w = motif.w * k;
    g.setAttribute('transform', `translate(${x + (item.flip ? w : 0)},${y}) scale(${item.flip ? -k : k},${k})`);
  }

  /** An ornament at `size` (a share of the shorter side): its width and height as shares of the page. */
  private sized(item: DecorationPlace, size: number): DecorationBox {
    const motif = MOTIFS[item.kind];
    const short = this.short();
    const h = size * short.y;
    const w = (motif.w / motif.h) * size * short.x;
    return { ...item, size, w, h };
  }

  /**
   * Near the side it grows from, an ornament stands on the border (a bough near the right-hand border is mirrored
   * to grow from it); away from it, it stands free.
   */
  private rooted(item: DecorationBox, free: boolean): DecorationBox {
    const border = this.border();
    if (!border || !MOTIFS[item.kind].root) return { ...item, rooted: false };
    const short = this.short();
    const near = (a: number, b: number, along: number) => !free && Math.abs(a - b) < ROOT_SNAP * along;
    if (MOTIFS[item.kind].root === 'left') {
      if (near(item.x, border.x, short.x)) return { ...item, x: border.x, flip: false, rooted: true };
      if (near(item.x + item.w, border.x + border.w, short.x)) return { ...item, x: border.x + border.w - item.w, flip: true, rooted: true };
    } else if (MOTIFS[item.kind].root === 'top') {
      if (near(item.y, border.y, short.y)) return { ...item, y: border.y, rooted: true };
    } else if (near(item.y + item.h, border.y + border.h, short.y)) {
      return { ...item, y: border.y + border.h - item.h, rooted: true };
    }
    return { ...item, rooted: false };
  }

  protected onDown(event: PointerEvent, index: number, what: 'move' | Corner): void {
    event.stopPropagation();
    if (event.button !== 0 || this.drag) return;
    event.preventDefault();
    const item = this.boxes()[index];
    if (!item) return;
    (event.currentTarget as HTMLElement).closest<HTMLElement>('.decoration-box')?.setPointerCapture(event.pointerId);
    this.selected.set(index);
    (event.currentTarget as HTMLElement).closest<HTMLElement>('.decoration-box')?.focus({ preventScroll: true });
    this.drag = { id: event.pointerId, index, what, x: event.clientX, y: event.clientY, start: item, moved: false };
  }

  protected onMove(event: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    event.stopPropagation();
    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 3) return;
    d.moved = true;
    this.dragging.set(true);
    // Pointer travel as shares of the page, however far it is zoomed in.
    const rect = this.host.nativeElement.getBoundingClientRect();
    const dx = (event.clientX - d.x) / (rect.width || 1);
    const dy = (event.clientY - d.y) / (rect.height || 1);
    const s = d.start;
    let item: DecorationBox;
    if (d.what === 'move') {
      // Kept on the page; Alt held: wherever the pointer puts it, not onto the border.
      // Inside the border: nothing reaches past the frame onto the edge of the paper.
      const b = this.border() ?? { x: 0, y: 0, w: 1, h: 1 };
      const x = Math.min(b.x + b.w - s.w, Math.max(b.x, s.x + dx));
      const y = Math.min(b.y + b.h - s.h, Math.max(b.y, s.y + dy));
      item = this.rooted({ ...s, x, y }, event.altKey);
    } else {
      // A corner dragged: the opposite corner stays, the drawing keeps its shape.
      const left = d.what.endsWith('w');
      const top = d.what.startsWith('n');
      const byW = ((left ? -dx : dx) + s.w) / s.w;
      const byH = ((top ? -dy : dy) + s.h) / s.h;
      const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, s.size * Math.max(byW, byH)));
      const next = this.sized(s, size);
      item = { ...next, x: left ? s.x + s.w - next.w : s.x, y: top ? s.y + s.h - next.h : s.y };
      // One standing on the border stays on it.
      if (s.rooted) {
        const kept = this.rooted(item, false);
        if (kept.rooted) item = kept;
      }
    }
    this.draft.set({ index: d.index, item });
    this.showAt(d.index, item);
  }

  protected onUp(event: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    event.stopPropagation();
    this.drag = null;
    this.dragging.set(false);
    const draft = this.draft();
    if (d.moved && draft) this.keep(this.items().map((item, i) => (i === draft.index ? draft.item : item)));
  }

  protected onContextMenu(event: MouseEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.selected.set(index);
    this.menu.emit({ index, x: event.clientX, y: event.clientY });
  }

  /** The arrow keys move the ornament picked a little (with Shift, further); Delete removes it; Escape lets go of it. */
  protected onKey(event: KeyboardEvent, index: number): void {
    const item = this.items()[index];
    if (!item) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      this.selected.set(null);
      this.keep(this.items().filter((_, i) => i !== index));
      return;
    }
    if (event.key === 'Escape' && this.selected() !== null) {
      // A menu open over the page (the ornament's own, say) is closed by this Escape too.
      if (!document.querySelector('stemma-context-menu')) event.stopPropagation();
      this.selected.set(null);
      return;
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const by = event.shiftKey ? 0.01 : 0.002;
    // A nudge along the border keeps it on the border; one away from it lets it stand free.
    const moved = { ...item, x: item.x + step[0] * by, y: item.y + step[1] * by };
    const side = rootSide(item.kind, item.flip);
    const along = side === 'bottom' || side === 'top' ? step[1] === 0 : side ? step[0] === 0 : true;
    const next = item.rooted && along ? this.rooted(moved, false) : { ...moved, rooted: false };
    this.showAt(index, next);
    this.draft.set({ index, item: next });
    this.keep(this.items().map((it, i) => (i === index ? next : it)));
  }

  private keep(list: readonly DecorationBox[]): void {
    this.placed.emit(list.map((d) => toPlace(d)));
  }
}

/** An ornament as it is kept, without the width and height the preview works with. */
export function toPlace(d: DecorationBox): DecorationPlace {
  const place: DecorationPlace = { kind: d.kind, x: round(d.x), y: round(d.y), size: round(d.size) };
  if (d.flip) place.flip = true;
  if (d.rooted) place.rooted = true;
  return place;
}

const round = (v: number) => Math.round(v * 10000) / 10000;
