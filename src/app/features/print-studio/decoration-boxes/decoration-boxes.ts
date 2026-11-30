import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecorationInk, DecorationKind, DecorationPlace, LegendBox } from '../../../core/model/types';
import { drawDecorations, placeDecorations, stretchOf } from '../../../core/poster/decorations';
import { SnapBox, SnapGap, SnapLine, SnapOptions, overlap, separate, snapBox } from './decoration-snap';
import { MOTIFS, motifOf, rootSide } from '../../../core/poster/decoration-motifs';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';

/** An ornament on the page as the preview shows it: where it is kept, with its width and height as shares of the page. */
export type DecorationBox = DecorationPlace & { w: number; h: number };

type Corner = 'nw' | 'ne' | 'sw' | 'se';
/** A side dragged to draw an ornament wider or narrower, as tall as ever. */
type Side = 'e' | 'w';

/** What each drawing is called. */
export const DECORATION_LABELS: Readonly<Record<DecorationKind, MessageKey>> = {
  bough: 'print.decoration.bough',
  trail: 'print.decoration.trail',
  sprig: 'print.decoration.sprig',
  fern: 'print.decoration.fern',
  meadow: 'print.decoration.meadow',
  vine: 'print.decoration.vine',
  bud: 'print.decoration.bud',
  garland: 'print.decoration.garland',
  willow: 'print.decoration.willow',
  laurel: 'print.decoration.laurel',
  tendril: 'print.decoration.tendril',
  spray: 'print.decoration.spray',
  ivy: 'print.decoration.ivy',
  rose: 'print.decoration.rose',
  blossom: 'print.decoration.blossom',
  frond: 'print.decoration.frond',
};

/** How near the border (as a share of the page's shorter side) an ornament that can grow out of it is put onto it. */
const ROOT_SNAP = 0.025;
/** How near (as a share of the page's shorter side) a box is pulled into line or into a gap, and the usual gap kept. */
const SNAP_REACH = 0.012;
const SNAP_GAP = 0.02;
/** The narrowest and the widest a drawing that can be drawn wider is drawn, as many times as wide as it is. */
const MIN_STRETCH = 0.5;
const MAX_STRETCH = 12;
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
  /** The other boxes on the page an ornament is lined up with while moved: the title's, the families' names'. */
  readonly others = input<readonly LegendBox[]>([]);
  /** How big the page is on paper, in millimetres, for the gaps' widths shown while moving; none on screen pages. */
  readonly pageMm = input<{ w: number; h: number } | null>(null);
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
  private drag: {
    id: number;
    index: number;
    what: 'move' | Corner | Side;
    x: number;
    y: number;
    start: DecorationBox;
    moved: boolean;
    /** What it lines up with: the other ornaments, the title and the names, the cards. */
    targets: SnapBox[];
    /** The other ornaments, which it never covers. */
    blockers: SnapBox[];
  } | null = null;
  /** While an ornament is moved: what it is lined up with, and the gaps it keeps, measured. */
  protected readonly snapLines = signal<readonly SnapLine[]>([]);
  protected readonly snapGaps = signal<readonly SnapGap[]>([]);
  protected readonly sides: readonly Side[] = ['e', 'w'];

  /** Whether an ornament can be drawn wider without growing taller. */
  protected stretches(kind: DecorationKind): boolean {
    return !!MOTIFS[kind].stretches;
  }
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

  /** The ornament's drawing on the page drawn again where its box is, as wide as the box. */
  private showAt(index: number, item: DecorationBox): void {
    const g = this.page()?.querySelector<SVGGElement>(`g[data-decoration="${index}"]`);
    const W = this.pageWidth();
    const H = this.pageHeight();
    if (!g || !W || !H) return;
    const placed = {
      kind: item.kind,
      variant: item.variant,
      x: item.x * W,
      y: item.y * H,
      w: item.w * W,
      h: item.h * H,
      flip: !!item.flip,
      rooted: !!item.rooted,
    };
    const holder = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    holder.innerHTML = drawDecorations([placed], this.ink());
    const fresh = holder.firstElementChild;
    if (!fresh) return;
    fresh.setAttribute('data-decoration', String(index));
    g.replaceWith(fresh);
  }

  /** An ornament at `size` (a share of the shorter side): its width and height as shares of the page. */
  private sized(item: DecorationPlace, size: number): DecorationBox {
    const motif = motifOf(item);
    const short = this.short();
    const h = size * short.y;
    const w = (motif.w / motif.h) * size * short.x * stretchOf(item);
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

  protected onDown(event: PointerEvent, index: number, what: 'move' | Corner | Side): void {
    event.stopPropagation();
    if (event.button !== 0 || this.drag) return;
    event.preventDefault();
    const item = this.boxes()[index];
    if (!item) return;
    (event.currentTarget as HTMLElement).closest<HTMLElement>('.decoration-box')?.setPointerCapture(event.pointerId);
    this.selected.set(index);
    (event.currentTarget as HTMLElement).closest<HTMLElement>('.decoration-box')?.focus({ preventScroll: true });
    this.drag = {
      id: event.pointerId,
      index,
      what,
      x: event.clientX,
      y: event.clientY,
      start: item,
      moved: false,
      targets: this.targets(index),
      blockers: this.blockers(index),
    };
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
      const inside = (x: number, y: number) => ({
        x: Math.min(b.x + b.w - s.w, Math.max(b.x, x)),
        y: Math.min(b.y + b.h - s.h, Math.max(b.y, y)),
      });
      let at = inside(s.x + dx, s.y + dy);
      // Lined up with the boxes about it, or a gap away from one beside it (Alt held: not).
      if (!event.altKey) {
        const snapped = snapBox({ ...s, ...at }, d.targets, this.snapOptions());
        at = inside(snapped.x, snapped.y);
        this.snapLines.set(snapped.lines);
        this.snapGaps.set(snapped.gaps);
      } else {
        this.clearSnap();
      }
      item = this.rooted({ ...s, ...at }, event.altKey);
      // Never over another ornament: pushed up against its side instead (one on the border along the border).
      const off = this.clear(item, d.blockers);
      if (!off) item = this.draft()?.item ?? s;
      else if (off !== item) {
        item = off;
        this.clearSnap();
      }
    } else if (d.what === 'e' || d.what === 'w') {
      // A side dragged: wider or narrower, as tall as ever; the other side stays.
      const b = this.border() ?? { x: 0, y: 0, w: 1, h: 1 };
      const base = s.w / stretchOf(s);
      const west = d.what === 'w';
      let edge = west ? Math.max(b.x, s.x + dx) : Math.min(b.x + b.w, s.x + s.w + dx);
      // The side moved lined up with the edges about it (Alt held: not).
      if (!event.altKey) {
        const reach = SNAP_REACH * this.short().x;
        const edges = d.targets.flatMap((o) => [o.x, o.x + o.w]).concat([b.x, b.x + b.w]);
        const near = edges.filter((e) => Math.abs(e - edge) < reach).sort((p, q) => Math.abs(p - edge) - Math.abs(q - edge))[0];
        if (near !== undefined) edge = near;
        const o = near === undefined ? undefined : d.targets.find((t) => t.x === near || t.x + t.w === near);
        this.snapLines.set(
          near === undefined ? [] : [{ x1: near, y1: Math.min(s.y, o?.y ?? s.y), x2: near, y2: Math.max(s.y + s.h, o ? o.y + o.h : s.y + s.h) }],
        );
      }
      // Not over another ornament beside it: the side stops where that one starts.
      for (const o of d.blockers) {
        if (!(o.y < s.y + s.h && s.y < o.y + o.h)) continue;
        if (west && o.x + o.w <= s.x + 1e-6) edge = Math.max(edge, o.x + o.w);
        if (!west && o.x >= s.x + s.w - 1e-6) edge = Math.min(edge, o.x);
      }
      const w = Math.min(base * MAX_STRETCH, Math.max(base * MIN_STRETCH, west ? s.x + s.w - edge : edge - s.x));
      item = { ...s, w, x: west ? s.x + s.w - w : s.x, stretch: w / base };
    } else {
      // A corner dragged: the opposite corner stays, the drawing keeps its shape.
      const left = d.what.endsWith('w');
      const top = d.what.startsWith('n');
      const byW = ((left ? -dx : dx) + s.w) / s.w;
      const byH = ((top ? -dy : dy) + s.h) / s.h;
      const wanted = Math.min(MAX_SIZE, Math.max(MIN_SIZE, s.size * Math.max(byW, byH)));
      const at = (size: number) => {
        const next = this.sized(s, size);
        let out: DecorationBox = { ...next, x: left ? s.x + s.w - next.w : s.x, y: top ? s.y + s.h - next.h : s.y };
        // One standing on the border stays on it.
        if (s.rooted) {
          const kept = this.rooted(out, false);
          if (kept.rooted) out = kept;
        }
        return out;
      };
      item = at(wanted);
      // Grown only as far as it goes without covering another ornament.
      if (wanted > s.size && d.blockers.some((o) => overlap(item, o))) {
        let lo = s.size;
        let hi = wanted;
        for (let k = 0; k < 20; k++) {
          const mid = (lo + hi) / 2;
          if (d.blockers.some((o) => overlap(at(mid), o))) hi = mid;
          else lo = mid;
        }
        item = at(lo);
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
    this.clearSnap();
    const draft = this.draft();
    if (d.moved && draft) this.keep(this.items().map((item, i) => (i === draft.index ? draft.item : item)));
  }

  private clearSnap(): void {
    if (this.snapLines().length) this.snapLines.set([]);
    if (this.snapGaps().length) this.snapGaps.set([]);
  }

  private snapOptions(): SnapOptions {
    const short = this.short();
    return {
      reach: { x: SNAP_REACH * short.x, y: SNAP_REACH * short.y },
      gap: { x: SNAP_GAP * short.x, y: SNAP_GAP * short.y },
      mm: this.pageMm(),
    };
  }

  /** The other ornaments, which one being moved or resized never covers. */
  private blockers(index: number): SnapBox[] {
    return this.boxes().filter((_, i) => i !== index);
  }

  /**
   * An ornament clear of the others: as it is, or pushed the shortest way up against one's side (along the border,
   * when it stands on it); none when there is no room for it.
   */
  private clear(item: DecorationBox, blockers: readonly SnapBox[]): DecorationBox | null {
    if (!blockers.some((o) => overlap(item, o))) return item;
    const side = item.rooted ? rootSide(item.kind, item.flip) : null;
    const axes = { x: side !== 'left' && side !== 'right', y: side !== 'top' && side !== 'bottom' };
    const at = { ...item, ...separate(item, blockers, this.border() ?? { x: 0, y: 0, w: 1, h: 1 }, axes) };
    return blockers.some((o) => overlap(at, o)) ? null : at;
  }

  /** What an ornament being moved lines up with: the other ornaments, the title and the names, the cards on the page. */
  private targets(index: number): SnapBox[] {
    const out: SnapBox[] = this.boxes().filter((_, i) => i !== index);
    out.push(...this.others());
    const page = this.host.nativeElement.getBoundingClientRect();
    if (page.width && page.height) {
      for (const card of this.page()?.querySelectorAll('svg [data-person]') ?? []) {
        const r = card.getBoundingClientRect();
        if (r.width && r.height)
          out.push({ x: (r.left - page.left) / page.width, y: (r.top - page.top) / page.height, w: r.width / page.width, h: r.height / page.height });
      }
    }
    return out;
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
    // Not onto another ornament.
    if (this.blockers(index).some((o) => overlap(next, o))) return;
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
  if (d.variant) place.variant = d.variant;
  const stretch = stretchOf(d);
  if (stretch !== 1) place.stretch = Math.round(stretch * 1000) / 1000;
  if (d.flip) place.flip = true;
  if (d.rooted) place.rooted = true;
  return place;
}

const round = (v: number) => Math.round(v * 10000) / 10000;
