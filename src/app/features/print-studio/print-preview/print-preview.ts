import { isHolderKey } from '../../../core/layout/moves';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { Anchor, DecorationInk, DecorationPlace, LegendBox, LineEnd, PrintSettings } from '../../../core/model/types';
import { NamesStyle, PosterResult } from '../../../core/poster/poster';
import { CardGap, GAP_WIDEST, gapAt, gapBetween, gapKey } from '../../../core/layout/gaps';
import { roundedPath } from '../../../core/layout/lines';
import { CardGapGuide, CardGuide, SnapCard, SnapStretch, snapCard, stretchesOf } from './card-snap';
import { addBend, endAt, endPoint, removeBend } from '../../../core/layout/moves';
import { I18n } from '../../../i18n/i18n';
import { Icon } from '../../../shared/icon/icon';
import { DecorationBox, DecorationBoxes } from '../decoration-boxes/decoration-boxes';

/**
 * The page as it will print, on a light table. The SVG is placed in the page
 * itself, so it uses the fonts the app has already loaded. A button opens it
 * in a window of its own. The preview can be zoomed into for a closer look
 * (the wheel, a double click, the buttons) and dragged about while zoomed;
 * that changes nothing on the print. The families' names sit in a box that
 * can be dragged elsewhere on the page and resized by its corners; the names
 * are fitted to it. A box that was moved waits where it was put, its
 * lettering with it and the cards as they were, until the move is applied
 * (the page is then drawn again around it) or discarded.
 */
@Component({
  selector: 'stemma-print-preview',
  imports: [Icon, DecorationBoxes],
  templateUrl: './print-preview.html',
  styleUrl: './print-preview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': "t('print.preview')", '(document:keydown)': 'onKey($event)' },
})
export class PrintPreview {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;

  /** The page as SVG markup, or null while it is being prepared. */
  readonly svg = input<string | null>(null);
  readonly width = input(0);
  readonly height = input(0);
  readonly summary = input('');
  readonly note = input<{ warn: boolean; text: string } | null>(null);
  /** Whether the page can have a window of its own here. */
  readonly canPopOut = input(false);
  /** The browser did not open that window. */
  readonly popOutFailed = input(false);
  readonly popOut = output<void>();
  /** The menu of the families' names' box was asked for (right click): where. */
  readonly boxMenu = output<{ x: number; y: number }>();
  /** A card's menu was asked for (right click, or a long press): the person's id, where, and the cards selected with it. */
  readonly cardMenu = output<CardMenuAsk>();
  /** A line's menu was asked for (right click): where, and what it can offer (see LineMenuAsk). */
  readonly lineMenu = output<LineMenuAsk>();
  /** The ornaments on the page, each in a box to move, resize or remove (PosterResult.decorations). */
  readonly decorations = input<readonly DecorationBox[]>([]);
  /** The line the ornaments grow out of (PosterResult.border). */
  readonly border = input<LegendBox | null>(null);
  /** An ornament about to be added, drawn faintly where it would go (see DecorationMenu.preview). */
  readonly decorationGhost = input<DecorationBox | null>(null);
  /** How big the page is on paper, in millimetres (none on a page that is not paper): gaps are measured in it. */
  readonly pageMm = input<{ w: number; h: number } | null>(null);
  /** How strongly the ornaments are drawn (PrintSettings.decorationInk). */
  readonly decorationInk = input<DecorationInk | undefined>(undefined);
  /** The ornaments as they are to be kept, after one was moved, resized or removed. */
  readonly decorationsChange = output<DecorationPlace[]>();
  /** An ornament's menu was asked for (right click): which one, and where. */
  readonly decorationMenu = output<{ index: number; x: number; y: number }>();
  /** The menu of the page itself was asked for (a right click on nothing else): where, on the screen and as shares of the page. */
  readonly pageMenu = output<{ x: number; y: number; at: { x: number; y: number }; page: { w: number; h: number } }>();
  /** How many cards have been moved by hand. */
  readonly moved = input(0);
  /** All of them back where the layout has them. */
  readonly unmove = output<void>();
  /** How many people have been brought onto the print by hand (from a card's menu). */
  readonly added = input(0);
  /** Nobody brought onto it by hand any more. */
  readonly unadd = output<void>();
  /** The lines from parents to children, whole (see PosterResult.lines). */
  readonly lines = input<readonly ChildLine[]>([]);
  /** The keys of the lines brought into their card elsewhere than the middle of its top, by hand (PrintSettings.lineEnds). */
  readonly endedKeys = input<readonly string[]>([]);
  /** A line brought into its card somewhere else: on which side of the card, and how far along it. */
  readonly lineEnd = output<{ key: string; end: LineEnd }>();
  /** How many lines have been led by hand. */
  readonly bent = input(0);
  /** All of them led by the layout again. */
  readonly unbend = output<void>();
  /** The keys of the lines led by hand: their bends are marked on the page, to be taken off with a right click. */
  readonly bentKeys = input<readonly string[]>([]);
  /** One line led by the layout again (its last bend taken off). */
  readonly lineUnbend = output<string>();
  /** A line led by hand: its key and its points, start to end, in the layout's units. */
  readonly lineBend = output<{ key: string; points: { x: number; y: number }[] }>();
  /** Cards dragged (or nudged with the arrow keys) to a new place, together: how far, in the layout's units. */
  readonly cardsMove = output<{ personIds: string[]; dx: number; dy: number; alone: boolean }>();
  /** The size of a card in the layout's units, for lining a dragged card up with the others. */
  readonly cardUnits = input<{ w: number; h: number } | null>(null);
  /**
   * The gap the layout keeps between two people's cards side by side (partners, brothers and sisters, families),
   * in the layout's units: a card dragged next to another snaps to it.
   */
  readonly gapFor = input<((a: string, b: string) => number) | null>(null);
  /** Gaps between two cards made wider by hand (PrintSettings.gaps): by gapKey, how much wider, in the layout's units. */
  readonly gaps = input<Readonly<Record<string, number>>>({});
  /** A gap made so much wider than the layout has it (0: as the layout has it). */
  readonly gapChange = output<{ key: string; by: number }>();
  /** Every gap as the layout has it again. */
  readonly ungap = output<void>();
  /** How many millimetres on paper one unit of the layout is: a gap's width is shown in millimetres. */
  readonly unitMm = input(0);
  /** How many gaps have been made wider by hand. */
  readonly gapped = input(0);
  /** People left out of this print by clicking, if any, with how to bring them back. */
  readonly omitted = input(0);
  /** The page is being drawn again: a note over the one shown before (see PrintModel.drawing). */
  readonly drawing = input(false);
  /** What the work is busy with just now, in words (PrintModel.note); the usual words when empty. */
  readonly progress = input('');
  readonly restore = output<void>();
  /** Where the families' names are, as shares of the page (see PosterResult.legend). */
  readonly legend = input<(LegendBox & { free: boolean }) | null>(null);
  /** Where the title is, the same way (see PosterResult.title). */
  readonly title = input<(LegendBox & { free: boolean }) | null>(null);
  /**
   * Boxes placed by hand: the names' box moved or resized, the title moved (its middle across and its top, as
   * shares of the page); null puts one back where the page has it by itself. They wait with the other changes
   * that wait (see `staged`) until applied.
   */
  readonly boxesPlace = output<BoxesPlaced>();
  /**
   * Where the boxes will be once the changes that wait are applied (moved here, held at another place, made
   * bigger or smaller): they are shown there, with their lettering, on the page as it is (see PrintModel.staged).
   */
  readonly staged = input<Partial<Record<Which, LegendBox>>>({});
  /** Some changes wait to be applied: a bar offers Apply and Discard. */
  readonly waiting = input(false);
  /** The gap the title's box and the names' box keep between them, as shares of the page: a box moved near the other snaps to it. */
  readonly boxGap = input<{ x: number; y: number } | null>(null);
  /** Which of the boxes keep a place of their own that no card stands on (the title always; the names when asked). */
  readonly blocking = input<{ legend: boolean; title: boolean }>({ legend: false, title: true });
  readonly apply = output<void>();
  readonly discard = output<void>();
  /** The families' names drawn into a box on this page (see PosterResult.namesIn): for showing them in a box being changed. */
  readonly namesIn = input<PosterResult['namesIn'] | null>(null);
  /** How the names are drawn into a box: where they stand in it, how big (see PosterResult.namesIn). */
  readonly namesStyle = input<NamesStyle>({});
  /** The page inside its margin: what a box being moved is lined up with. */
  readonly inner = input<LegendBox | null>(null);
  /** How far inside the margin the names held in a corner stand, clear of the frame (see PosterResult.cornerClear). */
  readonly cornerClear = input<Clear>(NO_CLEAR);

  protected readonly corners = ['nw', 'ne', 'sw', 'se'] as const;
  /** The box being dragged, where it is now. */
  private readonly boxDraft = signal<{ which: Which; box: LegendBox } | null>(null);
  /** The two boxes that can be moved about the page: the families' names (resized too) and the title. */
  protected readonly boxes = computed(() => {
    const draft = this.boxDraft();
    const staged = this.staged();
    const out: (LegendBox & { which: Which; free: boolean; pending: boolean; blocks: boolean })[] = [];
    for (const which of ['legend', 'title'] as const) {
      const at = which === 'legend' ? this.legend() : this.title();
      const moved = staged[which];
      if (!at) continue;
      const blocks = this.blocking()[which];
      if (draft?.which === which) out.push({ ...draft.box, which, free: true, pending: true, blocks });
      else if (moved) out.push({ ...moved, which, free: at.free, pending: this.waiting(), blocks });
      else out.push({ ...at, which, pending: false, blocks });
    }
    return out;
  });
  /** While a box is moved: lines from its corner to the margin, marked where the two are as long as each other. */
  protected readonly guides = signal<readonly Guide[]>([]);
  protected boxDrag: { id: number; which: Which; what: 'move' | Corner; x: number; y: number; start: LegendBox; moved: boolean } | null = null;

  protected readonly maxZoom = MAX_ZOOM;
  /** The closer look: the page `k` times bigger, moved by `x`, `y` pixels of the sheet. */
  protected readonly zoom = signal({ k: 1, x: 0, y: 0 });
  protected readonly zoomPercent = computed(() => Math.round(this.zoom().k * 100));
  protected readonly lensTransform = computed(() => {
    const z = this.zoom();
    return z.k === 1 ? 'none' : `translate(${z.x}px, ${z.y}px) scale(${z.k})`;
  });
  protected readonly panning = signal(false);
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null;
  /**
   * When a drag last ended, so the click that ends it does nothing. A time and not a flag: the click never
   * comes when the page was drawn again under the pointer in between, and the flag would then eat the next one.
   */
  private draggedAt = -Infinity;

  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    // Added up and applied once a frame: a touchpad sends many events a frame, and the page is drawn again for each.
    const w = (this.wheeled ??= { k: 1, x: event.clientX, y: event.clientY });
    w.k *= Math.exp(-event.deltaY * 0.0015);
    w.x = event.clientX;
    w.y = event.clientY;
    this.wheelFrame ??= requestAnimationFrame(() => {
      const done = this.wheeled;
      this.wheeled = null;
      this.wheelFrame = null;
      if (done) this.zoomAt(done.k, done.x, done.y);
    });
  }

  private wheeled: { k: number; x: number; y: number } | null = null;
  private wheelFrame: number | null = null;

  protected onDoubleClick(event: MouseEvent): void {
    if (this.zoom().k > 1) this.resetZoom();
    else this.zoomAt(2.5, event.clientX, event.clientY);
  }

  /** Zoom from the buttons: around the middle of the sheet. */
  protected zoomBy(factor: number): void {
    const box = this.sheetBox();
    if (box) this.zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2);
  }

  /** Whether the preview is zoomed in: Escape then goes back to the whole page (see PrintStudio). */
  zoomedIn(): boolean {
    return this.zoom().k > 1;
  }

  resetZoom(): void {
    this.zoom.set({ k: 1, x: 0, y: 0 });
  }

  /** Cards being dragged (the one under the pointer, and the others selected with it): where they and the pointer started, and the cards they can line up with. */
  private cardDrag: {
    id: number;
    /** The card under the pointer: it is the one lined up with the others. */
    el: SVGGElement;
    /** Who is moved: the card under the pointer, or every card selected with it. */
    personIds: string[];
    /** Every card that goes, with where it was. */
    els: { el: SVGGElement; at: { x: number; y: number } }[];
    from: DOMPoint;
    at: { x: number; y: number };
    w: number;
    h: number;
    /** The cards that stay, for it to line up with. */
    others: SnapCard[];
    /** The stretches of the lines that stay where they are (none that leads to or from a card that goes). */
    stretches: SnapStretch[];
    guides: SVGGElement | null;
    dx: number;
    dy: number;
    moved: boolean;
  } | null = null;

  /**
   * A stretch of a line being dragged across (a level stretch up or down, an upright one sideways): the line's
   * points with that stretch at `seg`, where the pointer and the stretch started, and what it can line up with.
   */
  private lineDrag:
    | (Stretch & {
        id: number;
        key: string;
        family: string;
        child: string;
        from: DOMPoint;
        inverse: DOMMatrix;
        unit: number;
        overlay: SVGPathElement;
        guide: SVGLineElement;
        moved: boolean;
      })
    | null = null;

  /**
   * The end of a line being dragged about its card's edge: along the side it comes in on (the stretch into the
   * card was taken hold of), or round the whole card (the dot at its end was).
   */
  private endDrag: {
    id: number;
    key: string;
    family: string;
    child: string;
    points: readonly { x: number; y: number }[];
    card: { x: number; y: number; w: number; h: number };
    along: LineEnd['side'] | null;
    inverse: DOMMatrix;
    unit: number;
    overlay: SVGPathElement;
    end: LineEnd;
    moved: boolean;
  } | null = null;

  /** The cards selected (by a click, Ctrl+click or a box drawn with the right button): moved together, nudged with the arrow keys. */
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  /** The line selected, by its key, and the stretch of it: a point on that stretch and which way the stretch runs. */
  protected readonly lineSel = signal<{ key: string; at: { x: number; y: number }; level: boolean } | null>(null);
  /** The box being drawn with the right button, in pixels of the sheet. */
  protected readonly marquee = signal<{ left: number; top: number; width: number; height: number } | null>(null);
  /** A press of the right button: it draws a box once it moves; until then it may still be a plain right click. */
  private boxSelect: { id: number; x: number; y: number; add: boolean; moved: boolean } | null = null;
  /** The menu asked for while the right button is down (on systems that ask at the press): opened on release, unless a box was drawn. */
  private pendingMenu: { target: Element | null; x: number; y: number } | null = null;
  /** A box was just drawn: the menu the browser asks for on release (Windows) is not opened. */
  private swallowMenu = false;
  /** Arrow key presses not yet handed on: shown on the page at once, handed on together once the keys rest. */
  private nudge:
    | { kind: 'cards'; ids: string[]; dx: number; dy: number; alone: boolean; els: { el: SVGGElement; at: { x: number; y: number } }[] }
    | (Stretch & { kind: 'line'; key: string; family: string; child: string; v: number; overlay: SVGPathElement })
    | { kind: 'end'; key: string; family: string; child: string; end: LineEnd; points: readonly { x: number; y: number }[]; card: Box; overlay: SVGPathElement }
    | null = null;
  private nudgeTimer: ReturnType<typeof setTimeout> | null = null;

  /** The cards selected, by person. */
  selectedIds(): string[] {
    return [...this.selected()];
  }

  /** Lets go of what is selected; false when nothing was. */
  clearSelection(): boolean {
    this.flushNudge();
    const had = this.selected().size > 0 || !!this.lineSel();
    if (this.selected().size) this.selected.set(new Set());
    this.lineSel.set(null);
    return had;
  }

  /**
   * The gap picked by a click in the empty room between two cards (see gapAt): its two people and, on the page
   * as it is drawn, where it is (in the layout's units). Kept while the page is drawn again, found there anew.
   */
  protected readonly gap = signal<CardGap | null>(null);
  /** How much wider than the layout has it the picked gap is now (while it is dragged: as far as it is dragged). */
  protected readonly gapBy = computed(() => {
    const g = this.gap();
    const draft = this.gapDraft();
    if (!g) return 0;
    return draft ?? this.gaps()[gapKey(g.a, g.b)] ?? 0;
  });
  /** How wide the picked gap is being dragged to, before it is let go of. */
  private readonly gapDraft = signal<number | null>(null);
  /** The picked gap being dragged wider or narrower: where the pointer started, and how far one unit of the layout is on screen. */
  private gapDrag: { id: number; from: DOMPoint; inverse: DOMMatrix; was: number; moved: boolean } | null = null;
  /** How much wider the picked gap is, in millimetres on paper as the page is drawn now. */
  protected readonly gapMm = computed(() => Math.max(1, Math.round(this.gapBy() * this.unitMm())));
  /** How much wider the picked gap was when the page shown was drawn: the band is drawn out or in from there until the next page comes. */
  private readonly gapDrawnBy = signal(0);
  /** How wide the picked gap is on paper now (as far as it is dragged), in millimetres; null on a page that is not paper. */
  protected readonly gapSizeMm = computed(() => {
    const g = this.gap();
    const unitMm = this.unitMm();
    if (!g || !unitMm) return null;
    return Math.max(0, g.to - g.from + this.gapBy() - this.gapDrawnBy()) * unitMm;
  });
  /** The picked gap's width, written out for the bar and the page. */
  protected readonly gapSizeText = computed(() => {
    const mm = this.gapSizeMm();
    return mm === null ? '' : this.t('print.gap.size', { mm: mmText(mm, this.i18n.locale().intl) });
  });
  /** How much one press of + or − widens or narrows a gap, in the layout's units. */
  protected readonly gapStep = 10;

  /** The cards on the page as drawn, in the layout's units, and the group they are drawn in. */
  private pageCards(): { group: SVGGraphicsElement; cards: { personId: string; ghost: boolean; x: number; y: number; w: number; h: number }[] } | null {
    const first = this.sheet()?.nativeElement.querySelector<SVGGElement>('g[data-person]');
    const group = first?.parentNode;
    if (!(group instanceof SVGGraphicsElement)) return null;
    const cards = [...group.querySelectorAll<SVGGElement>(':scope > g[data-person]')].map((g) => {
      const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
      const rect = g.querySelector('rect');
      return {
        personId: g.dataset['person'] ?? '',
        ghost: g.dataset['ghost'] === '1',
        x: Number(m?.[1] ?? 0),
        y: Number(m?.[2] ?? 0),
        w: Number(rect?.getAttribute('width')) || 0,
        h: Number(rect?.getAttribute('height')) || 0,
      };
    });
    return { group, cards };
  }

  /** Picks the gap between the two cards either side of a point on the screen; false when there is none there. */
  private pickGap(clientX: number, clientY: number): boolean {
    const page = this.pageCards();
    const inverse = page?.group.getScreenCTM()?.inverse();
    if (!page || !inverse) return false;
    const p = new DOMPoint(clientX, clientY).matrixTransform(inverse);
    // No wider than a few cards: a click far out in the margin picks nothing.
    const widest = (this.cardUnits()?.w ?? 188) * 3;
    // A question-mark card has no gap of its own to widen: the gap is that between the cards either side of it.
    const found = gapAt(
      page.cards.filter((c) => !isHolderKey(c.personId)),
      p,
      widest + GAP_WIDEST,
    );
    if (!found) return false;
    const by = this.gaps()[gapKey(found.a, found.b)] ?? 0;
    if (found.to - found.from - by > widest) return false;
    this.gap.set(found);
    this.gapDrawnBy.set(by);
    return true;
  }

  /** Lets go of the picked gap. */
  protected closeGap(): void {
    this.gap.set(null);
    this.gapDraft.set(null);
  }

  /** The picked gap made `by` wider than the layout has it (never narrower). */
  protected setGap(by: number): void {
    const g = this.gap();
    if (!g) return;
    this.gapChange.emit({ key: gapKey(g.a, g.b), by: Math.max(0, Math.min(GAP_WIDEST, Math.round(by))) });
  }

  /** The picked gap found again on the page drawn now (its cards may have moved), or let go of when its two cards no longer stand next to each other. */
  private findGap(): void {
    const g = untracked(() => this.gap());
    if (!g) return;
    const page = this.pageCards();
    const a = page?.cards.find((c) => c.personId === g.a && !c.ghost);
    const b = page?.cards.find((c) => c.personId === g.b && !c.ghost);
    const now = a && b ? gapBetween(a, b) : undefined;
    this.gap.set(now && now.a === g.a && now.axis === g.axis ? now : null);
    this.gapDrawnBy.set(this.gaps()[gapKey(g.a, g.b)] ?? 0);
  }

  /** The picked gap marked on the page: a band across it, as wide as it is dragged to. Drawn in the cards' group, so it zooms with them. */
  private drawGap(): void {
    const page = this.sheet()?.nativeElement;
    page?.querySelector('g.gap-pick')?.remove();
    const g = this.gap();
    const group = page?.querySelector('g[data-person]')?.parentNode;
    if (!g || !(group instanceof SVGGraphicsElement)) return;
    const to = g.to + this.gapBy() - this.gapDrawnBy();
    const ns = 'http://www.w3.org/2000/svg';
    const mark = document.createElementNS(ns, 'g');
    mark.setAttribute('class', 'gap-pick');
    const band = document.createElementNS(ns, 'rect');
    band.setAttribute('class', g.axis === 'y' ? 'gap-band down' : 'gap-band');
    const span = Math.max(to - g.from, 2);
    const [x, y, w, h] = g.axis === 'x' ? [g.from, g.lo, span, g.hi - g.lo] : [g.lo, g.from, g.hi - g.lo, span];
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, rx: 3 })) band.setAttribute(k, String(v));
    mark.appendChild(band);
    // Its width written beside it, a few pixels big however far the page is zoomed.
    const size = this.gapSizeText();
    const ctm = group.getScreenCTM();
    if (size && ctm) {
      const px = 1 / Math.hypot(ctm.a, ctm.b);
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('class', 'gap-size');
      text.setAttribute('font-size', String(12 * px));
      text.setAttribute('stroke-width', String(3 * px));
      if (g.axis === 'x') {
        text.setAttribute('x', String(x + w / 2));
        text.setAttribute('y', String(y - 5 * px));
        text.setAttribute('text-anchor', 'middle');
      } else {
        text.setAttribute('x', String(x + w + 6 * px));
        text.setAttribute('y', String(y + h / 2));
        text.setAttribute('dominant-baseline', 'middle');
      }
      text.textContent = size;
      mark.appendChild(text);
    }
    group.appendChild(mark);
  }

  /** The picked gap's band taken hold of: dragged, the gap goes wider or narrower. */
  private startGapDrag(event: PointerEvent): boolean {
    const g = this.gap();
    const inverse = (this.sheet()?.nativeElement.querySelector('g[data-person]')?.parentNode as SVGGraphicsElement | null)?.getScreenCTM()?.inverse();
    if (!g || !inverse) return false;
    event.preventDefault();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.gapDrag = { id: event.pointerId, from: new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse), inverse, was: this.gapBy(), moved: false };
    return true;
  }

  private dragGap(event: PointerEvent): void {
    const d = this.gapDrag!;
    const g = this.gap();
    if (!g) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(d.inverse);
    const delta = g.axis === 'x' ? p.x - d.from.x : p.y - d.from.y;
    if (!d.moved && Math.abs(delta) < 2) return;
    d.moved = true;
    // In steps of two units; with Alt held, exactly where it is put.
    const by = Math.max(0, Math.min(GAP_WIDEST, d.was + delta));
    this.gapDraft.set(event.altKey ? by : Math.round(by / 2) * 2);
  }

  private dropGap(): void {
    const d = this.gapDrag!;
    this.gapDrag = null;
    const draft = this.gapDraft();
    if (!d.moved || draft === null) {
      this.gapDraft.set(null);
      return;
    }
    this.draggedAt = performance.now();
    this.setGap(draft);
    // Shown as dragged until the page drawn with it comes.
  }

  protected onPointerDown(event: PointerEvent): void {
    const target = event.target as Element | null;
    // A right drag draws a box that selects the cards in it; a right click that does not move opens a menu (onContextMenu).
    if (event.pointerType === 'mouse' && event.button === 2) {
      this.swallowMenu = false;
      this.pendingMenu = null;
      if (target?.closest('.page-box, .gap-bar')) return;
      this.boxSelect = { id: event.pointerId, x: event.clientX, y: event.clientY, add: event.ctrlKey || event.metaKey || event.shiftKey, moved: false };
      return;
    }
    if (event.button !== 0) return;
    this.flushNudge();
    if (target?.closest('.gap-band') && this.startGapDrag(event)) return;
    // The dot at the end of the line selected: dragged round its card, the line comes in there.
    if (target?.closest('.end-handle') && this.startEndDrag(event, null)) return;
    const card = target?.closest<SVGGElement>('g[data-person]');
    // A card: dragged, it moves (with the others selected); let go where it was, it is a click (onClick).
    if (card && this.startCardDrag(event, card)) return;
    // A line: dragged, the stretch under the pointer goes across; let go where it was, it is a click (onClick).
    if (!target?.closest('.page-box') && this.startLineDrag(event)) return;
    if (this.zoom().k <= 1) return;
    event.preventDefault();
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }

  private startCardDrag(event: PointerEvent, card: SVGGElement): boolean {
    const parent = card.parentNode;
    if (!(parent instanceof SVGGraphicsElement)) return false;
    const inverse = parent.getScreenCTM()?.inverse();
    if (!inverse) return false;
    const personId = card.dataset['person'] ?? '';
    const sel = this.selected();
    const personIds = sel.has(personId) && sel.size > 1 ? [...sel] : [personId];
    const all = [...parent.querySelectorAll<SVGGElement>(':scope > g[data-person]')];
    const going = new Set([card, ...all.filter((g) => g.dataset['ghost'] !== '1' && personIds.includes(g.dataset['person'] ?? ''))]);
    const fallback = this.cardUnits()?.w ?? 188;
    const fallbackH = this.cardUnits()?.h ?? 66;
    const boxOf = (g: SVGGElement): SnapCard => ({ id: g.dataset['person'] ?? '', ...placeOf(g), w: widthOf(g, fallback), h: heightOf(g, fallbackH) });
    // A line that leads to or from a card that goes moves with it: only the others are lined up with. A line from
    // a couple's marker starts in the gap beside the partners' cards, so a little room round the cards counts.
    const goingBoxes = [...going].map(boxOf);
    const room = fallbackH * 0.6;
    const touches = (q: { x: number; y: number }) =>
      goingBoxes.some((b) => q.x >= b.x - room && q.x <= b.x + b.w + room && q.y >= b.y - room && q.y <= b.y + b.h + room);
    const staying = this.lines().filter((l) => !touches(l.points[0]) && !touches(l.points[l.points.length - 1]));
    event.preventDefault();
    this.cardDrag = {
      id: event.pointerId,
      el: card,
      personIds,
      els: [...going].map((el) => ({ el, at: placeOf(el) })),
      from: new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse),
      at: placeOf(card),
      w: widthOf(card, fallback),
      h: heightOf(card, fallbackH),
      others: all.filter((g) => !going.has(g)).map(boxOf),
      stretches: stretchesOf(staying.map((l) => l.points)),
      guides: null,
      dx: 0,
      dy: 0,
      moved: false,
    };
    return true;
  }

  /** The stretch of a line nearest to a point on the screen, within a few pixels: the line, which stretch, and the point in the layout's units. */
  private lineHit(clientX: number, clientY: number): { line: ChildLine; seg: number; p: DOMPoint; inverse: DOMMatrix; unit: number } | null {
    const ctm = this.sheet()?.nativeElement.querySelector<SVGPathElement>('path[data-child]')?.getScreenCTM();
    if (!ctm) return null;
    const inverse = ctm.inverse();
    const p = new DOMPoint(clientX, clientY).matrixTransform(inverse);
    const unit = 1 / Math.hypot(ctm.a, ctm.b);
    const reach = 7 * unit;
    let hit: { line: ChildLine; seg: number; d: number } | null = null;
    for (const line of this.lines()) {
      for (let i = 1; i < line.points.length; i++) {
        const d = distanceTo([line.points[i - 1], line.points[i]], p);
        if (d < reach && (!hit || d < hit.d)) hit = { line, seg: i - 1, d };
      }
    }
    return hit ? { line: hit.line, seg: hit.seg, p, inverse, unit } : null;
  }

  /** The stretch `seg` of a line made ready to be moved across, with what it can line up with (see Stretch). */
  private prepareStretch(line: ChildLine, at: number): Stretch {
    const points = line.points.map((q) => ({ x: q.x, y: q.y }));
    let seg = at;
    const a = points[seg];
    const b = points[seg + 1];
    const level = Math.abs(a.y - b.y) < 0.01;
    // The stretch out of the marker or into the card: a short piece of it stays, so the line still leaves and
    // enters as it should, and the rest goes across with a step.
    const stub = (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const t = Math.min(0.5, 12 / Math.max(len, 1));
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    };
    if (seg === 0) {
      const q = stub(points[0], points[1]);
      points.splice(1, 0, { ...q }, { ...q });
      seg = 2;
    }
    if (seg + 1 === points.length - 1) {
      const n = points.length;
      const q = stub(points[n - 1], points[n - 2]);
      points.splice(n - 1, 0, { ...q }, { ...q });
    }
    // A bend put on the line by hand at either end of the stretch: the stretch beyond it stays, and a step joins the two.
    const runsOn = (u: { x: number; y: number }, v: { x: number; y: number }) =>
      (Math.abs(u.x - v.x) > 0.01 || Math.abs(u.y - v.y) > 0.01) && (level ? Math.abs(u.y - v.y) < 0.01 : Math.abs(u.x - v.x) < 0.01);
    if (seg > 0 && runsOn(points[seg - 1], points[seg])) {
      points.splice(seg, 0, { ...points[seg] });
      seg++;
    }
    if (seg + 2 < points.length && runsOn(points[seg + 1], points[seg + 2])) points.splice(seg + 2, 0, { ...points[seg + 1] });
    // What the stretch can line up with: the same stretches of other lines, the edges and middles of the cards
    // (kept clear of by the layout's margin), the line's own two ends.
    const snaps: Snap[] = [];
    for (const other of this.lines()) {
      if (other === line) continue;
      for (let i = 1; i < other.points.length; i++) {
        const u = other.points[i - 1];
        const v = other.points[i];
        if (level && Math.abs(u.y - v.y) < 0.01) snaps.push({ v: u.y, lo: Math.min(u.x, v.x), hi: Math.max(u.x, v.x) });
        if (!level && Math.abs(u.x - v.x) < 0.01) snaps.push({ v: u.x, lo: Math.min(u.y, v.y), hi: Math.max(u.y, v.y) });
      }
    }
    const margin = 6;
    for (const c of this.pageCards()?.cards ?? []) {
      const [lo, hi] = level ? [c.x, c.x + c.w] : [c.y, c.y + c.h];
      for (const v of level ? [c.y - margin, c.y + c.h + margin, c.y + c.h / 2] : [c.x - margin, c.x + c.w + margin, c.x + c.w / 2]) snaps.push({ v, lo, hi });
    }
    for (const e of [line.points[0], line.points[line.points.length - 1]]) snaps.push(level ? { v: e.y, lo: e.x, hi: e.x } : { v: e.x, lo: e.y, hi: e.y });
    return {
      kept: new Set(points.filter((q) => line.points.some((o) => o.x === q.x && o.y === q.y))),
      points,
      seg,
      level,
      was: level ? points[seg].y : points[seg].x,
      snaps,
    };
  }

  /** Starts dragging the stretch of a line under the pointer (or, the stretch into the card, where the line comes in); false when there is none. */
  private startLineDrag(event: PointerEvent): boolean {
    const hit = this.lineHit(event.clientX, event.clientY);
    if (!hit) return false;
    // The stretch into the card: dragged along the card's edge, the line comes into it there.
    if (hit.seg === hit.line.points.length - 2 && this.startEndDrag(event, hit)) return true;
    const stretch = this.prepareStretch(hit.line, hit.seg);
    event.preventDefault();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.lineDrag = {
      ...stretch,
      id: event.pointerId,
      key: keyOf(hit.line),
      family: hit.line.familyId,
      child: hit.line.childId,
      from: hit.p,
      inverse: hit.inverse,
      unit: hit.unit,
      overlay: this.overlayPath(hit.unit),
      guide: this.guideLine(hit.unit),
      moved: false,
    };
    return true;
  }

  /** The line being changed, drawn over the page while it is (the line itself faded). */
  private overlayPath(unit: number): SVGPathElement {
    const overlay = document.createElementNS(SVG_NS, 'path');
    overlay.setAttribute('fill', 'none');
    overlay.setAttribute('stroke', '#d2452f');
    overlay.setAttribute('stroke-width', String(2 * unit));
    overlay.setAttribute('stroke-linecap', 'round');
    overlay.setAttribute('pointer-events', 'none');
    return overlay;
  }

  private guideLine(unit: number): SVGLineElement {
    const guide = document.createElementNS(SVG_NS, 'line');
    guide.setAttribute('class', 'line-guide');
    guide.setAttribute('stroke', '#d2452f');
    guide.setAttribute('stroke-width', String(1 * unit));
    guide.setAttribute('stroke-dasharray', `${5 * unit} ${4 * unit}`);
    guide.setAttribute('pointer-events', 'none');
    guide.style.display = 'none';
    return guide;
  }

  /** The overlay put on the page, over the cards, and the line it stands for faded (or, `on` false, shown again and the overlay taken off). */
  private showOverlay(overlay: SVGElement, family: string, child: string, on: boolean): void {
    const page = this.sheet()?.nativeElement;
    const group = page?.querySelector('g[data-person]')?.parentNode ?? page?.querySelector('path[data-child]')?.parentNode;
    if (on) group?.appendChild(overlay);
    else overlay.remove();
    for (const path of page?.querySelectorAll<SVGPathElement>(`path[data-family="${family}"][data-child="${child}"]`) ?? [])
      path.style.opacity = on ? '0.2' : '';
    page?.querySelector<SVGGElement>('g.line-pick')?.style.setProperty('display', on ? 'none' : '');
  }

  /**
   * The stretch follows the pointer across: pulled onto a stretch of another line, a card's edge (kept clear
   * of by the margin) or middle, or the line's own end when it comes near; otherwise in steps of four units.
   * With Alt held it goes exactly where it is put, the guide still showing what it is near.
   */
  private dragLine(event: PointerEvent): void {
    const d = this.lineDrag!;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(d.inverse);
    const delta = d.level ? p.y - d.from.y : p.x - d.from.x;
    if (!d.moved && Math.abs(delta) < 3 * d.unit) return;
    if (!d.moved) {
      d.moved = true;
      this.showOverlay(d.overlay, d.family, d.child, true);
      d.overlay.parentNode?.appendChild(d.guide);
    }
    let v = d.was + delta;
    const a = d.points[d.seg];
    const b = d.points[d.seg + 1];
    // The stretch's own reach along itself, to tell which of the things in line with it is nearest.
    const [from, to] = d.level ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const away = (s: Snap) => Math.max(0, s.lo - to, from - s.hi);
    // The nearest place within reach; of things in line there, only the one nearest the stretch is shown.
    const near = d.snaps
      .filter((s) => Math.abs(s.v - v) < 6 * d.unit)
      .sort((p, q) => {
        const off = Math.abs(p.v - v) - Math.abs(q.v - v);
        return Math.abs(off) > 0.01 ? off : away(p) - away(q);
      })[0];
    if (!event.altKey) v = near?.v ?? Math.round(v / 4) * 4;
    if (d.level) a.y = b.y = v;
    else a.x = b.x = v;
    d.overlay.setAttribute('d', roundedPath(d.points, 6));
    if (near === undefined) d.guide.style.display = 'none';
    else {
      d.guide.style.display = '';
      // From the stretch to what it is in line with, and no further.
      const lo = Math.min(from, near.lo);
      const hi = Math.max(to, near.hi);
      const [x1, y1, x2, y2] = d.level ? [lo, near.v, hi, near.v] : [near.v, lo, near.v, hi];
      d.guide.setAttribute('x1', String(x1));
      d.guide.setAttribute('y1', String(y1));
      d.guide.setAttribute('x2', String(x2));
      d.guide.setAttribute('y2', String(y2));
    }
  }

  /** The line let go of: kept as it was led, or (not moved) left to the click that follows. */
  private dropLine(): void {
    const d = this.lineDrag!;
    this.lineDrag = null;
    d.guide.remove();
    if (!d.moved) return;
    this.showOverlay(d.overlay, d.family, d.child, false);
    this.draggedAt = performance.now();
    const a = d.points[d.seg];
    const b = d.points[d.seg + 1];
    this.lineSel.set({ key: d.key, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, level: d.level });
    this.lineBend.emit({ key: d.key, points: tidied(d.points, d.kept) });
  }

  /** The card of a line's child, where the line ends on it (a child may stand twice on the page). */
  private childCard(childId: string, end: { x: number; y: number }): Box | undefined {
    const cards = (this.pageCards()?.cards ?? []).filter((c) => c.personId === childId);
    const on = cards.find((c) => end.x > c.x - 0.6 && end.x < c.x + c.w + 0.6 && end.y > c.y - 0.6 && end.y < c.y + c.h + 0.6);
    return on ?? cards.sort((p, q) => Math.hypot(p.x + p.w / 2 - end.x, p.y - end.y) - Math.hypot(q.x + q.w / 2 - end.x, q.y - end.y))[0];
  }

  /**
   * Starts dragging where a line comes into its card: along the side it comes in on (`hit`, the stretch into the
   * card taken hold of), or anywhere round the card (no `hit`: the dot at the end of the line selected).
   */
  private startEndDrag(event: PointerEvent, hit: { line: ChildLine; inverse: DOMMatrix; unit: number } | null): boolean {
    const sel = this.lineSel();
    const line = hit?.line ?? this.lines().find((l) => keyOf(l) === sel?.key);
    const group = this.pageCards()?.group;
    const ctm = group?.getScreenCTM();
    if (!line || !ctm) return false;
    const end = line.points[line.points.length - 1];
    const card = this.childCard(line.childId, end);
    if (!card) return false;
    const unit = hit?.unit ?? 1 / Math.hypot(ctm.a, ctm.b);
    const now = endAt(card, end);
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.endDrag = {
      id: event.pointerId,
      key: keyOf(line),
      family: line.familyId,
      child: line.childId,
      points: line.points,
      card,
      along: hit ? now.side : null,
      inverse: hit?.inverse ?? ctm.inverse(),
      unit,
      overlay: this.overlayPath(unit),
      end: now,
      moved: false,
    };
    return true;
  }

  /** Where the line comes in follows the pointer round the card: pulled to the middle and the quarters of a side (not with Alt held). */
  private dragEnd(event: PointerEvent): void {
    const d = this.endDrag!;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(d.inverse);
    const was = endPoint(d.card, d.end);
    if (!d.moved && Math.hypot(p.x - was.x, p.y - was.y) < 3 * d.unit && d.along === null) return;
    if (!d.moved) {
      const from = d.points[d.points.length - 1];
      if (d.along && Math.abs((d.along === 'top' || d.along === 'bottom' ? p.x - from.x : p.y - from.y) / d.unit) < 3) return;
      d.moved = true;
      this.showOverlay(d.overlay, d.family, d.child, true);
    }
    const e: LineEnd = d.along
      ? { side: d.along, at: d.along === 'top' || d.along === 'bottom' ? (p.x - d.card.x) / d.card.w : (p.y - d.card.y) / d.card.h }
      : endAt(d.card, p);
    e.at = snapShare(e.at, (d.along === 'left' || d.along === 'right' || e.side === 'left' || e.side === 'right' ? d.card.h : d.card.w) / d.unit, event.altKey);
    d.end = e;
    d.overlay.setAttribute('d', roundedPath(into(d.points, endPoint(d.card, e), e.side), 6));
  }

  private dropEnd(): void {
    const d = this.endDrag!;
    this.endDrag = null;
    if (!d.moved) return;
    this.showOverlay(d.overlay, d.family, d.child, false);
    this.draggedAt = performance.now();
    this.lineEnd.emit({ key: d.key, end: d.end });
  }

  /**
   * The cards follow the pointer, the one under it pulled into line with a card it is nearly level with or nearly
   * under, and next to a card in its row, to the gap the layout keeps between those two (partners, brothers and
   * sisters, families); with Alt held they go exactly where they are put, the guides still showing what is near.
   */
  private dragCard(event: PointerEvent): void {
    const c = this.cardDrag;
    const parent = c?.el.parentNode;
    if (!c || !(parent instanceof SVGGraphicsElement)) return;
    const inverse = parent.getScreenCTM()?.inverse();
    if (!inverse) return;
    const now = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
    let dx = now.x - c.from.x;
    let dy = now.y - c.from.y;
    const size = this.cardUnits() ?? { w: 188, h: 66 };
    if (!c.moved && Math.hypot(dx, dy) < size.h * 0.08) return;
    if (!c.moved) {
      c.moved = true;
      c.el.setPointerCapture?.(event.pointerId);
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
      for (const { el } of c.els) parent.appendChild(el);
      // What is dragged is what is selected.
      if (!this.selected().has(c.el.dataset['person'] ?? '')) this.selected.set(new Set(c.personIds));
      this.lineSel.set(null);
    }
    c.guides?.remove();
    c.guides = null;
    const free = event.altKey;
    // Pulled from a few pixels away on the screen, however far in or out the page is zoomed.
    const ctm = parent.getScreenCTM();
    const perPixel = ctm ? 1 / Math.hypot(ctm.a, ctm.b) : 1;
    const gapFor = this.gapFor();
    const personId = c.el.dataset['person'] ?? '';
    const snapped = snapCard({ x: c.at.x + dx, y: c.at.y + dy, w: c.w, h: c.h }, c.others, {
      reach: Math.max(10 * perPixel, size.h * 0.14),
      gapFor: gapFor && !isHolderKey(personId) ? (other) => (isHolderKey(other) ? undefined : gapFor(personId, other)) : undefined,
      lines: c.stretches,
    });
    if (!free) {
      dx = snapped.x - c.at.x;
      dy = snapped.y - c.at.y;
    }
    if (snapped.lines.length || snapped.gaps.length) {
      c.guides = this.drawMoveGuides(parent, snapped.lines, snapped.gaps, perPixel);
    }
    c.dx = dx;
    c.dy = dy;
    for (const { el, at } of c.els) el.setAttribute('transform', `translate(${at.x + dx},${at.y + dy})`);
  }

  /**
   * The guides of a card being moved, drawn among the cards: dashed lines where it is in line with another (or with
   * a line), and each gap it keeps measured, with a tick at either end and its width in millimetres on paper.
   */
  private drawMoveGuides(parent: SVGGraphicsElement, lines: readonly CardGuide[], gaps: readonly CardGapGuide[], perPixel: number): SVGGElement {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'move-guides');
    const line = (x1: number, y1: number, x2: number, y2: number, cls?: string) => {
      const l = document.createElementNS(SVG_NS, 'line');
      for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) l.setAttribute(k, String(v));
      // As thick and as finely dashed on the screen however far the page is zoomed.
      l.style.strokeWidth = String(1.2 * perPixel);
      l.style.strokeDasharray = cls ? 'none' : `${5 * perPixel} ${4 * perPixel}`;
      if (cls) l.setAttribute('class', cls);
      g.appendChild(l);
    };
    for (const l of lines) line(l.x1, l.y1, l.x2, l.y2);
    const tick = 5 * perPixel;
    const unitMm = this.unitMm();
    for (const gap of gaps) {
      const level = Math.abs(gap.y1 - gap.y2) < 1e-6;
      line(gap.x1, gap.y1, gap.x2, gap.y2, 'measure');
      for (const [x, y] of [
        [gap.x1, gap.y1],
        [gap.x2, gap.y2],
      ])
        if (level) line(x, y - tick, x, y + tick, 'measure');
        else line(x - tick, y, x + tick, y, 'measure');
      if (!unitMm) continue;
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('class', 'gap-size');
      text.setAttribute('font-size', String(11 * perPixel));
      text.setAttribute('stroke-width', String(3 * perPixel));
      text.setAttribute('x', String(level ? (gap.x1 + gap.x2) / 2 : gap.x1 + tick * 1.6));
      text.setAttribute('y', String(level ? gap.y1 - tick * 1.6 : (gap.y1 + gap.y2) / 2));
      text.setAttribute('text-anchor', level ? 'middle' : 'start');
      text.setAttribute('dominant-baseline', level ? 'auto' : 'middle');
      text.textContent = this.t('print.gap.size', { mm: mmText(gap.width * unitMm, this.i18n.locale().intl) });
      g.appendChild(text);
    }
    parent.appendChild(g);
    return g;
  }

  /** The box drawn with the right button follows the pointer, once it has moved a little. */
  private dragBoxSelect(event: PointerEvent): void {
    const b = this.boxSelect!;
    const sheet = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!b.moved && Math.hypot(event.clientX - b.x, event.clientY - b.y) < 4) return;
    if (!b.moved) {
      b.moved = true;
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    }
    this.marquee.set({
      left: Math.min(b.x, event.clientX) - sheet.left,
      top: Math.min(b.y, event.clientY) - sheet.top,
      width: Math.abs(event.clientX - b.x),
      height: Math.abs(event.clientY - b.y),
    });
  }

  /** The box drawn let go of: the cards it touches are selected (added to those selected, with Ctrl or Shift held). Not moved, it was a right click. */
  private dropBoxSelect(event: PointerEvent): void {
    const b = this.boxSelect!;
    this.boxSelect = null;
    const menu = this.pendingMenu;
    this.pendingMenu = null;
    this.marquee.set(null);
    if (!b.moved) {
      // Only a right click: the menu it asked for at the press opens now.
      if (menu && event.type === 'pointerup') this.contextAt(menu.target, menu.x, menu.y);
      return;
    }
    this.swallowMenu = true;
    setTimeout(() => (this.swallowMenu = false), 300);
    if (event.type !== 'pointerup') return;
    const [x0, x1] = [Math.min(b.x, event.clientX), Math.max(b.x, event.clientX)];
    const [y0, y1] = [Math.min(b.y, event.clientY), Math.max(b.y, event.clientY)];
    const picked = new Set(b.add ? this.selected() : []);
    for (const g of this.sheet()?.nativeElement.querySelectorAll<SVGGElement>('g[data-person]') ?? []) {
      if (g.dataset['ghost'] === '1') continue;
      const r = g.getBoundingClientRect();
      if (r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1) picked.add(g.dataset['person'] ?? '');
    }
    picked.delete('');
    this.selected.set(picked);
    this.lineSel.set(null);
  }

  /**
   * The lines that run under the pointer, or just beside it (they are thin): one line where it leads to one
   * child, all of a family's where it is the stretch they share.
   */
  private linesAt(clientX: number, clientY: number): ChildLine[] {
    const ctm = this.sheet()?.nativeElement.querySelector<SVGPathElement>('path[data-child]')?.getScreenCTM();
    if (!ctm) return [];
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    // Seven pixels of the screen, in the layout's units.
    const reach = 7 / Math.hypot(ctm.a, ctm.b);
    const far = this.lines().map((l) => ({ l, d: distanceTo(l.points, p) }));
    const nearest = Math.min(reach, ...far.map((f) => f.d));
    return nearest < reach ? far.filter((f) => f.d <= nearest + 0.75).map((f) => f.l) : [];
  }

  /** The lines under the pointer, marked on the page: a click selects one, a right click offers what can be done with it. */
  private marked = '';
  private markLines(event: PointerEvent): void {
    const page = this.sheet()?.nativeElement;
    if (!page) return;
    const on = !!(event.target as Element | null)?.closest('[data-person], .page-box, .gap-band, .end-handle');
    const hits = on ? [] : this.linesAt(event.clientX, event.clientY);
    const key = hits.map((h) => `${h.familyId} ${h.childId}`).join('|');
    if (key === this.marked) return;
    this.marked = key;
    const cut = new Set(hits.map((h) => `${h.familyId} ${h.childId}`));
    for (const path of page.querySelectorAll<SVGPathElement>('path[data-child]'))
      path.classList.toggle('cut', cut.has(`${path.dataset['family']} ${path.dataset['child']}`));
    page.classList.toggle('on-line', hits.length > 0);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.boxSelect?.id === event.pointerId) {
      this.dragBoxSelect(event);
      return;
    }
    if (this.gapDrag?.id === event.pointerId) {
      this.dragGap(event);
      return;
    }
    if (this.cardDrag?.id === event.pointerId) {
      this.dragCard(event);
      return;
    }
    if (this.lineDrag?.id === event.pointerId) {
      this.dragLine(event);
      return;
    }
    if (this.endDrag?.id === event.pointerId) {
      this.dragEnd(event);
      return;
    }
    const d = this.drag;
    if (!d && !event.buttons) this.markLines(event);
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) {
      d.moved = true;
      this.panning.set(true);
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    }
    d.x = event.clientX;
    d.y = event.clientY;
    const z = this.zoom();
    this.zoom.set(this.clamp({ k: z.k, x: z.x + dx, y: z.y + dy }));
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.boxSelect?.id === event.pointerId) {
      this.dropBoxSelect(event);
      return;
    }
    if (this.gapDrag?.id === event.pointerId) {
      this.dropGap();
      return;
    }
    const c = this.cardDrag;
    if (c?.id === event.pointerId) {
      this.cardDrag = null;
      c.guides?.remove();
      if (c.moved) this.draggedAt = performance.now();
      // With Ctrl (or Cmd) held, the cards go alone: what hangs under them stays.
      if (c.moved && c.personIds.length) this.cardsMove.emit({ personIds: c.personIds, dx: c.dx, dy: c.dy, alone: event.ctrlKey || event.metaKey });
      return;
    }
    if (this.lineDrag?.id === event.pointerId) {
      this.dropLine();
      return;
    }
    if (this.endDrag?.id === event.pointerId) {
      this.dropEnd();
      return;
    }
    if (this.drag?.id !== event.pointerId) return;
    if (this.drag.moved) this.draggedAt = performance.now();
    this.drag = null;
    this.panning.set(false);
  }

  /** Where a box is: where it was last put, applied or not. */
  private boxAt(which: Which): LegendBox | null {
    const at = this.staged()[which] ?? (which === 'legend' ? this.legend() : this.title());
    return at ? { x: at.x, y: at.y, w: at.w, h: at.h } : null;
  }

  protected onBoxDown(event: PointerEvent, which: Which, what: 'move' | Corner): void {
    const at = this.boxAt(which);
    if (event.button !== 0 || !at || this.boxDrag) return;
    event.stopPropagation();
    event.preventDefault();
    const box = event.currentTarget instanceof HTMLElement ? event.currentTarget.closest('.page-box') : null;
    box?.setPointerCapture(event.pointerId);
    this.boxDrag = { id: event.pointerId, which, what, x: event.clientX, y: event.clientY, start: at, moved: false };
  }

  protected onBoxMove(event: PointerEvent): void {
    const d = this.boxDrag;
    const sheet = this.sheetBox();
    if (!d || d.id !== event.pointerId || !sheet) return;
    event.stopPropagation();
    // Pointer travel as shares of the page, however far it is zoomed in.
    const k = this.zoom().k;
    const dx = (event.clientX - d.x) / (sheet.width * k);
    const dy = (event.clientY - d.y) / (sheet.height * k);
    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 3) return;
    d.moved = true;
    let box = movedBox(d.start, d.what, dx, dy);
    const inner = this.inner();
    if (d.what === 'move' && inner) {
      // Lined up with the margin and the middle of the page; with Alt held, wherever the pointer puts it.
      // The names pulled into a corner stand where the page holds them there: clear of the frame's flourishes.
      const clear = d.which === 'legend' ? this.cornerClear() : NO_CLEAR;
      const lined = alignBox(box, inner, this.ratio(), !event.altKey, clear);
      box = lined.box;
      this.guides.set(lined.guides);
      // Near the other box, a gap away from it: snapped there (Alt held: not).
      const other = this.boxes().find((b) => b.which !== d.which);
      const gap = this.boxGap();
      if (other && gap && !event.altKey) box = snapToGap(box, other, gap);
    }
    this.boxDraft.set({ which: d.which, box });
  }

  protected onBoxUp(event: PointerEvent): void {
    const d = this.boxDrag;
    if (!d || d.id !== event.pointerId) return;
    event.stopPropagation();
    this.boxDrag = null;
    this.guides.set([]);
    const draft = this.boxDraft();
    if (d.moved && draft) this.putBox(d.which, draft.box, d.what !== 'move');
    else this.boxDraft.set(null);
  }

  /** What each group of lettering was drawn as on this page, before it was drawn again into a box being changed. */
  private readonly drawnAs = new WeakMap<Element, string>();

  /**
   * The title and the families' names follow their boxes while those are moved, and until the changes are
   * applied or discarded: the lettering is shown where it will go, on the page as it is, and the cards stay
   * where they are. The title is moved, and made bigger or smaller with its box; the names are drawn again into
   * their box as it is now, so a box being made bigger or smaller shows at once how they will stand in it.
   */
  private showMoved(): void {
    const page = this.sheet()?.nativeElement;
    const w = this.width();
    const h = this.height();
    if (!page || !w || !h) return;
    const round = (v: number) => Math.round(v * 100) / 100 || 0;
    for (const which of ['legend', 'title'] as const) {
      const group = page.querySelector<SVGGElement>(which === 'legend' ? 'g.pp-legend' : 'g.pp-title');
      const at = which === 'legend' ? this.legend() : this.title();
      const now = this.boxes().find((b) => b.which === which);
      if (!group || !at || !now) continue;
      const changed = now.pending || !!this.staged()[which];
      const namesIn = this.namesIn();
      if (which === 'legend' && namesIn) {
        if (changed) {
          if (!this.drawnAs.has(group)) this.drawnAs.set(group, group.innerHTML);
          group.innerHTML = namesIn(now, this.namesStyle());
        } else if (this.drawnAs.has(group)) {
          group.innerHTML = this.drawnAs.get(group)!;
          this.drawnAs.delete(group);
        }
        group.removeAttribute('transform');
        continue;
      }
      // Moved with its box, middle to middle, and as much bigger or smaller as its box is.
      const k = changed && at.h > 0 ? now.h / at.h : 1;
      const from = { x: (at.x + at.w / 2) * w, y: (at.y + at.h / 2) * h };
      const to = { x: (now.x + now.w / 2) * w, y: (now.y + now.h / 2) * h };
      const still = Math.abs(k - 1) < 0.001;
      if (still && !round(to.x - from.x) && !round(to.y - from.y)) group.removeAttribute('transform');
      else if (still) group.setAttribute('transform', `translate(${round(to.x - from.x)} ${round(to.y - from.y)})`);
      else
        group.setAttribute(
          'transform',
          `translate(${round(to.x)} ${round(to.y)}) scale(${Math.round(k * 1000) / 1000}) translate(${round(-from.x)} ${round(-from.y)})`,
        );
    }
  }

  /** A box put somewhere, or (`sized`) made bigger or smaller: it waits like that, with the other changes, until applied. */
  private putBox(which: Which, box: LegendBox, sized = false): void {
    this.boxDraft.set(null);
    // Let go of at one of the places the settings offer (it snapped there): held there, so the settings show it.
    const inner = this.inner();
    const anchor = !sized && inner ? anchorOf(box, inner, which === 'legend' ? this.cornerClear() : NO_CLEAR) : undefined;
    if (which === 'legend') this.boxesPlace.emit({ legendBox: box, legendSizedOnly: sized, ...(anchor ? { legendAnchor: anchor } : {}) });
    else this.boxesPlace.emit({ titleAt: { x: box.x + box.w / 2, y: box.y }, ...(anchor?.startsWith('top') ? { titleAnchor: anchor } : {}) });
  }

  /**
   * The families' names' box made as small as what is drawn in it (the heading and the names), where it is now: waiting to be applied like any change of the box. False when there is
   * nothing to measure.
   */
  fitNamesBox(): boolean {
    const page = this.sheet()?.nativeElement;
    const group = page?.querySelector<SVGGElement>('g.pp-legend');
    const w = this.width();
    const h = this.height();
    if (!group || !w || !h) return false;
    let b: DOMRect;
    try {
      b = group.getBBox();
    } catch {
      return false;
    }
    if (!b.width || !b.height) return false;
    // A hair of room round them, never more than the box has now: it only ever gets smaller.
    const pad = Math.min(w, h) * 0.002;
    const now = this.boxAt('legend');
    let x0 = Math.max(0, b.x - pad) / w;
    let y0 = Math.max(0, b.y - pad) / h;
    let x1 = Math.min(w, b.x + b.width + pad) / w;
    let y1 = Math.min(h, b.y + b.height + pad) / h;
    if (now) {
      x0 = Math.max(x0, now.x);
      y0 = Math.max(y0, now.y);
      x1 = Math.min(x1, now.x + now.w);
      y1 = Math.min(y1, now.y + now.h);
    }
    if (x1 <= x0 || y1 <= y0) return false;
    this.putBox('legend', { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, true);
    return true;
  }

  /** A box put by hand goes back where the page has it by itself (once applied). */
  protected resetBox(which: Which): void {
    this.boxesPlace.emit(which === 'legend' ? { legendBox: null } : { titleAt: null });
  }

  /** Arrow keys move the box a little; with Shift they make the names' box bigger or smaller. Enter applies what waits. */
  protected onBoxKey(event: KeyboardEvent, which: Which): void {
    if (event.key === 'Enter' && this.waiting()) {
      event.preventDefault();
      event.stopPropagation();
      this.apply.emit();
      return;
    }
    const at = this.boxAt(which);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!at || !step) return;
    event.preventDefault();
    event.stopPropagation();
    const d = 0.01;
    const sizing = event.shiftKey && which === 'legend';
    this.putBox(which, movedBox(at, sizing ? 'se' : 'move', step[0] * d, step[1] * d), sizing);
  }

  /** Zooms by `factor` keeping the point under (`cx`, `cy`) on screen still. */
  private zoomAt(factor: number, cx: number, cy: number): void {
    const box = this.sheetBox();
    if (!box) return;
    const z = this.zoom();
    const k = Math.min(MAX_ZOOM, Math.max(1, z.k * factor));
    if (k === 1) return this.resetZoom();
    const px = cx - box.left;
    const py = cy - box.top;
    // The page point under the pointer stays under it.
    const x = px - ((px - z.x) / z.k) * k;
    const y = py - ((py - z.y) / z.k) * k;
    this.zoom.set(this.clamp({ k, x, y }));
  }

  /** Keeps the zoomed page covering the sheet: no empty edge comes into view. */
  private clamp(z: { k: number; x: number; y: number }): { k: number; x: number; y: number } {
    const box = this.sheetBox();
    if (!box) return z;
    return { k: z.k, x: Math.min(0, Math.max(box.width - box.width * z.k, z.x)), y: Math.min(0, Math.max(box.height - box.height * z.k, z.y)) };
  }

  private sheetBox(): DOMRect | undefined {
    return this.sheet()?.nativeElement.parentElement?.parentElement?.getBoundingClientRect();
  }

  /**
   * A click selects: a card (with Ctrl, Cmd or Shift held, it is added to the cards selected, or taken out of
   * them), or the stretch of a line under the pointer. Anywhere else, nothing is selected any more. A click never
   * leaves anyone out: that is in the menus (a right click).
   */
  protected onClick(event: Event): void {
    if (performance.now() - this.draggedAt < 350) return;
    if (!(event instanceof MouseEvent)) return;
    const target = event.target as Element | null;
    const id = target?.closest<SVGGElement>('[data-person]')?.dataset['person'];
    if (id) {
      const sel = new Set(this.selected());
      if (event.ctrlKey || event.metaKey || event.shiftKey) {
        if (sel.has(id)) sel.delete(id);
        else sel.add(id);
      } else {
        sel.clear();
        sel.add(id);
      }
      this.selected.set(sel);
      this.lineSel.set(null);
      return;
    }
    if (target?.closest('.page-box, .gap-band, .end-handle')) return;
    const hit = this.lineHit(event.clientX, event.clientY);
    if (hit) {
      this.selectStretch(hit.line, hit.seg, hit.p);
      return;
    }
    // Anywhere else: nothing selected, and the gap picked (with a right click) let go of.
    this.clearSelection();
    this.closeGap();
  }

  /** A stretch of a line selected: the line, and where on it (the point nearest to `p` on the stretch). */
  private selectStretch(line: ChildLine, seg: number, p: { x: number; y: number }): void {
    const a = line.points[seg];
    const b = line.points[seg + 1];
    const level = Math.abs(a.y - b.y) < 0.01;
    const clamp = (v: number, u: number, w: number) => Math.min(Math.max(u, w), Math.max(Math.min(u, w), v));
    const at = level ? { x: clamp(p.x, a.x, b.x), y: a.y } : { x: a.x, y: clamp(p.y, a.y, b.y) };
    if (this.selected().size) this.selected.set(new Set());
    this.lineSel.set({ key: keyOf(line), at, level });
  }

  /** The stretch of the line selected, on the page as it is drawn now: the one nearest to where it was picked, running the same way. */
  private selectedStretch(): { line: ChildLine; seg: number } | null {
    const sel = this.lineSel();
    const line = sel ? this.lines().find((l) => keyOf(l) === sel.key) : undefined;
    if (!sel || !line) return null;
    let best: { seg: number; d: number } | null = null;
    for (let i = 1; i < line.points.length; i++) {
      const a = line.points[i - 1];
      const b = line.points[i];
      const level = Math.abs(a.y - b.y) < 0.01;
      const d = distanceTo([a, b], sel.at) + (level === sel.level ? 0 : 1000);
      if (!best || d < best.d) best = { seg: i - 1, d };
    }
    return best ? { line, seg: best.seg } : null;
  }

  /** A right click: the menu of what is under the pointer (onContextMenu). */
  protected onContextMenu(event: MouseEvent): void {
    // The release of a right drag that drew a box.
    if (this.swallowMenu || this.marquee()) {
      event.preventDefault();
      this.swallowMenu = false;
      return;
    }
    const target = event.target as Element | null;
    // Asked for at the press (macOS, Linux): it waits to see whether the press becomes a drag.
    if (this.boxSelect && !target?.closest('.page-box, .gap-bar')) {
      event.preventDefault();
      this.pendingMenu = { target, x: event.clientX, y: event.clientY };
      return;
    }
    if (this.contextAt(target, event.clientX, event.clientY)) event.preventDefault();
  }

  /** The menu of what is at a point on the screen: the names' box, a card, a line; or the gap between two cards picked. False when there is nothing there. */
  private contextAt(target: Element | null, x: number, y: number): boolean {
    this.flushNudge();
    // The families' names' box: its own menu.
    if (target?.closest('.legend-box:not(.title-box)')) {
      this.boxMenu.emit({ x, y });
      return true;
    }
    const id = target?.closest<SVGGElement>('[data-person]')?.dataset['person'];
    if (id) {
      // The card asked about is selected, with the others selected when it is one of them.
      if (!this.selected().has(id)) this.selected.set(new Set([id]));
      this.lineSel.set(null);
      this.cardMenu.emit({ personId: id, x, y, selected: [...this.selected()] });
      return true;
    }
    if (target?.closest('.page-box, .gap-bar')) return false;
    const ask = this.lineAsk(x, y);
    if (ask) {
      this.lineMenu.emit(ask);
      return true;
    }
    // The room between two cards: that gap picked. Nothing else there: the page's own menu (adding an ornament).
    return this.pickGap(x, y) || this.openPageMenu(x, y);
  }

  /** Nothing else under a right click at (`x`, `y`) on the screen: the page's own menu (adding an ornament there). False off the page. */
  private openPageMenu(x: number, y: number): boolean {
    const page = this.sheet()?.nativeElement.getBoundingClientRect();
    if (!page?.width || !page.height) return false;
    const at = { x: (x - page.left) / page.width, y: (y - page.top) / page.height };
    if (at.x < 0 || at.y < 0 || at.x > 1 || at.y > 1) return false;
    this.lineSel.set(null);
    if (this.selected().size) this.selected.set(new Set());
    this.pageMenu.emit({ x, y, at, page: { w: page.width, h: page.height } });
    return true;
  }

  /**
   * What a right click on a line can offer: who hangs on the stretch there (every line that shares it), the bend of
   * a line led by hand under the pointer to take off, or else a bend to put on the line there, for it to be led on
   * either side of it. The line is selected. Null when there is no line there.
   */
  private lineAsk(clientX: number, clientY: number): LineMenuAsk | null {
    const ctm = this.sheet()?.nativeElement.querySelector<SVGPathElement>('path[data-child]')?.getScreenCTM();
    if (!ctm) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    const reach = 7 / Math.hypot(ctm.a, ctm.b);
    const bent = new Set(this.bentKeys());
    // A bend of a line led by hand, the nearest within reach.
    let near: { line: ChildLine; i: number; d: number } | null = null;
    for (const line of this.lines()) {
      if (!bent.has(keyOf(line))) continue;
      for (let i = 1; i < line.points.length - 1; i++) {
        const d = Math.hypot(line.points[i].x - p.x, line.points[i].y - p.y);
        if (d < reach * 1.2 && (!near || d < near.d)) near = { line, i, d };
      }
    }
    const hits = near ? [near.line] : this.linesAt(clientX, clientY);
    if (!hits.length) return null;
    // Of the lines that share the stretch, the one led by hand already, or the first.
    const line = near?.line ?? hits.find((l) => bent.has(keyOf(l))) ?? hits[0];
    const key = keyOf(line);
    const shared = near ? this.linesAt(clientX, clientY) : hits;
    let seg = 0;
    for (let i = 1, best = Infinity; i < line.points.length; i++) {
      const d = distanceTo([line.points[i - 1], line.points[i]], p);
      if (d < best) [best, seg] = [d, i - 1];
    }
    this.selectStretch(line, seg, p);
    return {
      x: clientX,
      y: clientY,
      key,
      cuts: (shared.length ? shared : [line]).map((h) => ({ familyId: h.familyId, childId: h.childId })),
      bendOff: near ? removeBend(near.line.points, near.i) : undefined,
      bendOn: near ? undefined : addBend(line.points, p)?.points,
      bent: bent.has(key),
      ended: this.endedKeys().includes(key),
    };
  }

  /**
   * The arrow keys nudge what is selected: the cards (Shift: further; Ctrl: alone, as when dragged), or the stretch
   * of the line selected across (up or down a level stretch, sideways an upright one), or along the card's edge
   * where the stretch is the one into the card. Shown at once, handed on once the keys rest.
   */
  protected onKey(event: KeyboardEvent): void {
    const step = ARROWS[event.key];
    if (!step || event.defaultPrevented || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], dialog, .card-menu, .page-box, .decoration-box')) return;
    if (document.querySelector('dialog[open]')) return;
    const by = event.shiftKey ? 10 : 2;
    const [sx, sy] = [step[0] * by, step[1] * by];
    if (this.selected().size) this.nudgeCards(sx, sy, event.ctrlKey || event.metaKey);
    else if (!this.lineSel() || !this.nudgeLine(sx, sy)) return;
    event.preventDefault();
    if (this.nudgeTimer) clearTimeout(this.nudgeTimer);
    this.nudgeTimer = setTimeout(() => this.flushNudge(), NUDGE_REST);
  }

  private nudgeCards(dx: number, dy: number, alone: boolean): void {
    let n = this.nudge;
    if (n?.kind !== 'cards') {
      this.flushNudge();
      const ids = [...this.selected()];
      const cards = [...(this.sheet()?.nativeElement.querySelectorAll<SVGGElement>('g[data-person]') ?? [])].filter(
        (g) => g.dataset['ghost'] !== '1' && ids.includes(g.dataset['person'] ?? ''),
      );
      n = this.nudge = { kind: 'cards', ids, dx: 0, dy: 0, alone: false, els: cards.map((el) => ({ el, at: placeOf(el) })) };
    }
    n.dx += dx;
    n.dy += dy;
    n.alone ||= alone;
    for (const { el, at } of n.els) el.setAttribute('transform', `translate(${at.x + n.dx},${at.y + n.dy})`);
  }

  /** The stretch of the line selected nudged; false when the key goes along it (and it is not the one into the card). */
  private nudgeLine(dx: number, dy: number): boolean {
    let n = this.nudge;
    const sel = this.lineSel()!;
    if (!n || n.kind === 'cards' || n.key !== sel.key) {
      this.flushNudge();
      const found = this.selectedStretch();
      const unit = this.unitOnScreen();
      if (!found || !unit) return false;
      const { line, seg } = found;
      const base = { key: keyOf(line), family: line.familyId, child: line.childId, overlay: this.overlayPath(unit) };
      const end = line.points[line.points.length - 1];
      const card = seg === line.points.length - 2 ? this.childCard(line.childId, end) : undefined;
      n = this.nudge = card
        ? { ...base, kind: 'end', end: endAt(card, end), points: line.points, card }
        : { ...this.prepareStretch(line, seg), ...base, kind: 'line', v: 0 };
    }
    if (n.kind === 'end') {
      const along = n.end.side === 'top' || n.end.side === 'bottom';
      const by = along ? dx : dy;
      if (!by) return false;
      n.end = { ...n.end, at: Math.min(1, Math.max(0, n.end.at + by / (along ? n.card.w : n.card.h))) };
      this.showOverlay(n.overlay, n.family, n.child, true);
      n.overlay.setAttribute('d', roundedPath(into(n.points, endPoint(n.card, n.end), n.end.side), 6));
      return true;
    }
    if (n.kind !== 'line') return false;
    const by = n.level ? dy : dx;
    if (!by) return false;
    n.v += by;
    const a = n.points[n.seg];
    const b = n.points[n.seg + 1];
    if (n.level) a.y = b.y = n.was + n.v;
    else a.x = b.x = n.was + n.v;
    this.showOverlay(n.overlay, n.family, n.child, true);
    n.overlay.setAttribute('d', roundedPath(n.points, 6));
    return true;
  }

  /** How long one layout unit is on the screen, in pixels; 0 before the page is drawn. */
  private unitOnScreen(): number {
    const ctm = this.pageCards()?.group.getScreenCTM();
    return ctm ? 1 / Math.hypot(ctm.a, ctm.b) : 0;
  }

  /** The arrow key presses that wait handed on, as one change. */
  private flushNudge(): void {
    if (this.nudgeTimer) clearTimeout(this.nudgeTimer);
    this.nudgeTimer = null;
    const n = this.nudge;
    this.nudge = null;
    if (!n) return;
    if (n.kind === 'cards') {
      if (n.dx || n.dy) this.cardsMove.emit({ personIds: n.ids, dx: n.dx, dy: n.dy, alone: n.alone });
      return;
    }
    this.showOverlay(n.overlay, n.family, n.child, false);
    if (n.kind === 'end') {
      this.lineEnd.emit({ key: n.key, end: n.end });
      return;
    }
    if (!n.v) return;
    const a = n.points[n.seg];
    const b = n.points[n.seg + 1];
    this.lineSel.set({ key: n.key, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, level: n.level });
    this.lineBend.emit({ key: n.key, points: tidied(n.points, n.kept) });
  }

  /**
   * What is selected marked on the page (only in the preview): a frame round each card selected, inside the card
   * so it goes with it when dragged; the line selected drawn over, with a dot where it comes into its card that
   * can be dragged round the card.
   */
  private drawSelection(): void {
    const page = this.sheet()?.nativeElement;
    if (!page) return;
    for (const mark of page.querySelectorAll('.pick-mark, g.line-pick')) mark.remove();
    const sel = this.selected();
    for (const g of page.querySelectorAll<SVGGElement>('g[data-person]')) {
      if (g.dataset['ghost'] === '1' || !sel.has(g.dataset['person'] ?? '')) continue;
      const rect = g.querySelector('rect');
      const w = Number(rect?.getAttribute('width')) || 0;
      const h = Number(rect?.getAttribute('height')) || 0;
      const mark = document.createElementNS(SVG_NS, 'rect');
      mark.setAttribute('class', 'pick-mark');
      for (const [k, v] of Object.entries({ x: -4, y: -4, width: w + 8, height: h + 8, rx: 7 })) mark.setAttribute(k, String(v));
      g.appendChild(mark);
    }
    const found = this.selectedStretch();
    const group = this.pageCards()?.group;
    if (!found || !group) return;
    const { line, seg } = found;
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'line-pick');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'line-picked');
    path.setAttribute('d', roundedPath(line.points, 6));
    g.appendChild(path);
    const stretch = document.createElementNS(SVG_NS, 'path');
    stretch.setAttribute('class', 'stretch-picked');
    stretch.setAttribute('d', `M${line.points[seg].x},${line.points[seg].y}L${line.points[seg + 1].x},${line.points[seg + 1].y}`);
    g.appendChild(stretch);
    const end = line.points[line.points.length - 1];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('class', 'end-handle');
    for (const [k, v] of Object.entries({ cx: end.x, cy: end.y, r: 5 })) dot.setAttribute(k, String(v));
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = this.t('print.connector');
    dot.appendChild(title);
    g.appendChild(dot);
    group.appendChild(g);
  }

  /** The bends of the lines led by hand marked on the page (only in the preview): dots a right click takes off. */
  private drawBends(): void {
    const page = this.sheet()?.nativeElement;
    page?.querySelector('g.bend-dots')?.remove();
    const path = page?.querySelector<SVGPathElement>('path[data-child]');
    const parent = path?.parentNode;
    const bent = new Set(this.bentKeys());
    if (!page || !(parent instanceof SVGGElement) || !bent.size) return;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'bend-dots');
    for (const line of this.lines()) {
      if (!bent.has(line.key ?? `${line.familyId}|${line.childId}`)) continue;
      for (const q of line.points.slice(1, -1)) {
        const c = document.createElementNS(ns, 'circle');
        for (const [k, v] of Object.entries({ cx: q.x, cy: q.y, r: 3.2 })) c.setAttribute(k, String(v));
        g.appendChild(c);
      }
    }
    parent.appendChild(g);
  }

  private readonly sheet = viewChild<ElementRef<HTMLDivElement>>('sheet');
  /** Width divided by height of the page, for sizing the sheet. */
  protected readonly ratio = computed(() => (this.width() && this.height() ? this.width() / this.height() : 1.414));

  constructor() {
    effect(() => {
      const svg = this.svg();
      const host = this.sheet()?.nativeElement;
      if (host) {
        host.innerHTML = svg ?? '';
        // A new page has no line marked on it yet.
        host.classList.remove('on-line');
        this.marked = '';
      }
      // The gap picked is found on the new page, drawn as wide as it now is.
      untracked(() => {
        this.findGap();
        this.gapDraft.set(null);
      });
      // A new page: what still waits is shown on it.
      untracked(() => this.showMoved());
    });
    effect(() => this.showMoved());
    effect(() => {
      this.svg();
      this.drawGap();
    });
    effect(() => {
      this.svg();
      this.lines();
      this.drawBends();
    });
    // What is selected, marked on the page drawn now.
    effect(() => {
      this.svg();
      this.lines();
      this.selected();
      this.lineSel();
      untracked(() => this.drawSelection());
    });
    // Another paper or orientation is another page: back to the whole of it.
    effect(() => {
      this.ratio();
      untracked(() => this.resetZoom());
    });
  }
}

/** How far the preview zooms in. */
const MAX_ZOOM = 8;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** How long the arrow keys rest before what they nudged is handed on, in milliseconds. */
const NUDGE_REST = 450;

/** Which way each arrow key nudges. */
const ARROWS: Partial<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Where a card is drawn, in the layout's units (its transform). */
function placeOf(g: Element): { x: number; y: number } {
  const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '');
  return { x: Number(m?.[1] ?? 0), y: Number(m?.[2] ?? 0) };
}

function widthOf(g: Element, fallback: number): number {
  return Number(g.querySelector('rect')?.getAttribute('width')) || fallback;
}

function heightOf(g: Element, fallback: number): number {
  return Number(g.querySelector('rect')?.getAttribute('height')) || fallback;
}

/** Millimetres to one decimal place (none when whole), as the language writes numbers. */
export function mmText(mm: number, locale: string): string {
  return mm.toLocaleString(locale, { maximumFractionDigits: 1 });
}

/** A line's key, for keeping it as it was led by hand. */
function keyOf(l: ChildLine): string {
  return l.key ?? `${l.familyId}|${l.childId}`;
}

/** A share along a card's side (`length` pixels long on the screen), pulled to its middle or a quarter when within a few pixels of one (not with `free`). */
export function snapShare(at: number, length: number, free = false): number {
  const share = Math.min(1, Math.max(0, at));
  if (free || !length) return share;
  const mark = Math.round(share * 4) / 4;
  return Math.abs(mark - share) * length < 6 ? mark : share;
}

/**
 * A line drawn into its card at `end` on `side`, for showing where it will come in while that is changed: the
 * line up to its stretch into the card, then a step to just outside the card there and in. (The page leads it
 * there properly once it is let go of.)
 */
export function into(points: readonly { x: number; y: number }[], end: { x: number; y: number }, side: LineEnd['side']): { x: number; y: number }[] {
  const stub = 14;
  const keep = points.slice(0, -1);
  const q = keep[keep.length - 1] ?? end;
  const out =
    side === 'top'
      ? { x: end.x, y: end.y - stub }
      : side === 'bottom'
        ? { x: end.x, y: end.y + stub }
        : side === 'left'
          ? { x: end.x - stub, y: end.y }
          : { x: end.x + stub, y: end.y };
  const corner = side === 'top' || side === 'bottom' ? { x: q.x, y: out.y } : { x: out.x, y: q.y };
  return tidied([...keep, corner, out, end], new Set());
}

/** A box in the layout's units. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A stretch of a line made ready to be moved across: the line's points (with what it takes put in, see
 * prepareStretch) with the stretch at `seg`, which way it runs, where it was, what it can line up with, and the
 * points the line had before (only these may stay in the middle of a straight run).
 */
interface Stretch {
  kept: Set<{ x: number; y: number }>;
  points: { x: number; y: number }[];
  seg: number;
  level: boolean;
  was: number;
  snaps: Snap[];
}

/** A place a stretch being dragged can line up with (`v`), and how far along the stretch's way what is there reaches. */
interface Snap {
  v: number;
  lo: number;
  hi: number;
}

/** A card's menu asked for: whose, where on the screen, and every card selected with it (the card itself among them). */
export interface CardMenuAsk {
  personId: string;
  x: number;
  y: number;
  selected: string[];
}

/** A line's menu asked for (see PrintPreview.lineAsk). */
export interface LineMenuAsk {
  x: number;
  y: number;
  /** The line asked about. */
  key: string;
  /** Every line on the stretch under the pointer, by who hangs on it: what leaving them out takes away. */
  cuts: { familyId: string; childId: string }[];
  /** The bend under the pointer taken off: the line's points then, or null for the line to be led by the layout again. */
  bendOff?: { x: number; y: number }[] | null;
  /** A bend put on the line under the pointer: the line's points then. */
  bendOn?: { x: number; y: number }[];
  /** The line is led by hand. */
  bent: boolean;
  /** The line comes into its card elsewhere than the middle of its top. */
  ended: boolean;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type Which = 'legend' | 'title';

/** Boxes placed by hand (see PrintPreview.boxesPlace); null for one put back. */
export interface BoxesPlaced {
  legendBox?: LegendBox | null;
  /** The names' box was made bigger or smaller where it is, and not dragged anywhere. */
  legendSizedOnly?: boolean;
  titleAt?: { x: number; y: number } | null;
  /** The title was let go of at one of its places along the top (snapped there): held there, as if picked. */
  titleAnchor?: Anchor;
  /** The names' box was let go of at one of the page's places (snapped there): its size held there, as if picked. */
  legendAnchor?: Anchor;
}

/**
 * What boxes placed by hand change in the print settings. What was dragged somewhere is no longer held at its
 * anchor; the names' box only made bigger or smaller stays held, at its new size. Put back, either is where
 * the page has it by itself.
 */
export function placedSettings(placed: BoxesPlaced): Partial<PrintSettings> {
  return {
    ...('legendBox' in placed ? { legendBox: placed.legendBox ?? undefined } : {}),
    ...('legendBox' in placed && !(placed.legendBox && placed.legendSizedOnly) ? { legendAnchor: placed.legendAnchor } : {}),
    ...(placed.titleAnchor ? { titleAt: undefined, titleAnchor: placed.titleAnchor === 'top' ? undefined : placed.titleAnchor } : {}),
    ...('titleAt' in placed && !placed.titleAnchor ? { titleAt: placed.titleAt ?? undefined, titleAnchor: undefined } : {}),
  };
}

/** How near a box has to stand to one of the page's places to be taken as held there: about what snapping leaves. */
const AT_ANCHOR = 0.002;

/** How far inside the margin a box held in a corner stands, as shares of the page's width and height. */
export interface Clear {
  x: number;
  y: number;
}
const NO_CLEAR: Clear = { x: 0, y: 0 };

/**
 * The place of the page (a corner, the middle of a side, the middle) a box stands at inside the margin
 * (`inner`), lined up across and down as alignBox snaps it: none when it stands anywhere else. In a corner it
 * stands `clear` inside the margin, as the page holds it there.
 */
export function anchorOf(box: LegendBox, inner: LegendBox, clear: Clear = NO_CLEAR): Anchor | undefined {
  const near = (a: number, b: number) => Math.abs(a - b) < AT_ANCHOR;
  const cornerX = near(box.x, inner.x + clear.x) ? 'left' : near(box.x + box.w, inner.x + inner.w - clear.x) ? 'right' : undefined;
  const cornerY = near(box.y, inner.y + clear.y) ? 'top' : near(box.y + box.h, inner.y + inner.h - clear.y) ? 'bottom' : undefined;
  if (cornerX && cornerY) return `${cornerY}-${cornerX}` as Anchor;
  const across = near(box.x, inner.x)
    ? 'left'
    : near(box.x + box.w / 2, inner.x + inner.w / 2)
      ? 'middle'
      : near(box.x + box.w, inner.x + inner.w)
        ? 'right'
        : undefined;
  const down = near(box.y, inner.y)
    ? 'top'
    : near(box.y + box.h / 2, inner.y + inner.h / 2)
      ? 'middle'
      : near(box.y + box.h, inner.y + inner.h)
        ? 'bottom'
        : undefined;
  if (!across || !down) return undefined;
  if (down === 'middle') return across === 'middle' ? 'center' : across;
  // On the margin in a corner, where the page would not hold it (the frame's flourishes are there): not held.
  if (across !== 'middle' && (clear.x || clear.y)) return undefined;
  return across === 'middle' ? down : (`${down}-${across}` as Anchor);
}

/** A line shown while a box is moved, in shares of the page; `equal` where it marks two margins of one length. */
export interface Guide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  equal: boolean;
}

/** How near (as a share of the page's height) a box has to be for it to be pulled into line. */
const SNAP = 0.012;

/**
 * A box being moved, lined up with the page inside its margin (`inner`): pulled onto the margin, into the
 * middle of the page, or to where it is as far from the side as from the top or the foot, when it is nearly
 * there. With it, the lines to show: from the box's corner nearest a corner of the page to the two margins
 * there (marked when they are the same length), and through the middle of the page when the box is in it.
 * `ratio` is the page's width over its height; without `snap` the box stays where it is and only the lines
 * are worked out. Pulled into a corner, it stands `clear` inside the margin there: where the page holds a box
 * in that corner (clear of the frame's flourishes).
 */
export function alignBox(box: LegendBox, inner: LegendBox, ratio: number, snap = true, clear: Clear = NO_CLEAR): { box: LegendBox; guides: Guide[] } {
  let { x, y } = box;
  // Margins in one unit, the page's height: a share across is `ratio` times a share down.
  const gaps = () => ({
    left: (x - inner.x) * ratio,
    right: (inner.x + inner.w - x - box.w) * ratio,
    top: y - inner.y,
    foot: inner.y + inner.h - y - box.h,
  });
  if (snap) {
    let g = gaps();
    // Near where a corner holds it (or on the margin there): in that corner, clear of the frame.
    const [left, right] = [inner.x + clear.x, inner.x + inner.w - box.w - clear.x];
    const [top, foot] = [inner.y + clear.y, inner.y + inner.h - box.h - clear.y];
    const nearX = (to: number, edge: number) => Math.abs(x - to) * ratio < SNAP || Math.abs(x - edge) * ratio < SNAP;
    const nearY = (to: number, edge: number) => Math.abs(y - to) < SNAP || Math.abs(y - edge) < SNAP;
    const cornerX =
      Math.abs(g.left - g.right) < SNAP * 2 ? undefined : nearX(left, inner.x) ? left : nearX(right, inner.x + inner.w - box.w) ? right : undefined;
    const cornerY = Math.abs(g.top - g.foot) < SNAP * 2 ? undefined : nearY(top, inner.y) ? top : nearY(foot, inner.y + inner.h - box.h) ? foot : undefined;
    if (cornerX !== undefined && cornerY !== undefined) {
      x = cornerX;
      y = cornerY;
    } else {
      if (Math.abs(g.left - g.right) < SNAP * 2) x = inner.x + (inner.w - box.w) / 2;
      else if (Math.abs(g.left) < SNAP) x = inner.x;
      else if (Math.abs(g.right) < SNAP) x = inner.x + inner.w - box.w;
      if (Math.abs(g.top - g.foot) < SNAP * 2) y = inner.y + (inner.h - box.h) / 2;
      else if (Math.abs(g.top) < SNAP) y = inner.y;
      else if (Math.abs(g.foot) < SNAP) y = inner.y + inner.h - box.h;
      // As far from the nearer side as from the top or the foot, whichever is nearer.
      g = gaps();
      const side = Math.min(g.left, g.right);
      const end = Math.min(g.top, g.foot);
      if (side > SNAP / 2 && end > SNAP / 2 && Math.abs(side - end) < SNAP)
        x = g.left <= g.right ? inner.x + end / ratio : inner.x + inner.w - box.w - end / ratio;
    }
  }
  const g = gaps();
  const same = (a: number, b: number) => Math.abs(a - b) < 0.0012;
  const left = g.left <= g.right;
  const top = g.top <= g.foot;
  const cx = left ? x : x + box.w;
  const cy = top ? y : y + box.h;
  const equal = same(left ? g.left : g.right, top ? g.top : g.foot);
  const guides: Guide[] = [
    { x1: cx, y1: cy, x2: left ? inner.x : inner.x + inner.w, y2: cy, equal },
    { x1: cx, y1: cy, x2: cx, y2: top ? inner.y : inner.y + inner.h, equal },
  ];
  if (same(g.left, g.right)) guides.push({ x1: x + box.w / 2, y1: inner.y, x2: x + box.w / 2, y2: inner.y + inner.h, equal: true });
  if (same(g.top, g.foot)) guides.push({ x1: inner.x, y1: y + box.h / 2, x2: inner.x + inner.w, y2: y + box.h / 2, equal: true });
  return { box: { ...box, x, y }, guides };
}

/** The smallest the names' box can be made, as a share of the page. */
const MIN_BOX = 0.04;

/** A line from parents to a child, as the layout has it. */
export interface ChildLine {
  /** The line's key (`family|child`), for keeping it as it was led by hand. */
  key?: string;
  familyId: string;
  childId: string;
  points: readonly { x: number; y: number }[];
}

/** How far a point is from a line of straight stretches. */
export function distanceTo(points: readonly { x: number; y: number }[], p: { x: number; y: number }): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))));
  }
  return best;
}

/** `start` moved, or one corner of it dragged, by `dx`, `dy` (shares of the page), kept on the page. */
export function movedBox(start: LegendBox, what: 'move' | Corner, dx: number, dy: number): LegendBox {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (what === 'move') return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
  let { x, y } = start;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (what === 'nw' || what === 'sw') x = clamp(x + dx, 0, right - MIN_BOX);
  else right = clamp(right + dx, x + MIN_BOX, 1);
  if (what === 'nw' || what === 'ne') y = clamp(y + dy, 0, bottom - MIN_BOX);
  else bottom = clamp(bottom + dy, y + MIN_BOX, 1);
  return { x, y, w: right - x, h: bottom - y };
}

/** How near a box has to come to the gap from the other one to snap to it, as a share of the page's width and height. */
const GAP_SNAP = 0.012;

/**
 * A box moved above or under another (their sides across each other), or beside it (their tops and feet
 * across each other), is put exactly the gap away from it when it is within a hair of that.
 */
function snapToGap(box: LegendBox, other: LegendBox, gap: { x: number; y: number }): LegendBox {
  let { x, y } = box;
  const across = box.x < other.x + other.w && other.x < box.x + box.w;
  const level = box.y < other.y + other.h && other.y < box.y + box.h;
  if (across) {
    const under = other.y + other.h + gap.y;
    const over = other.y - gap.y - box.h;
    if (Math.abs(box.y - under) < GAP_SNAP) y = under;
    else if (Math.abs(box.y - over) < GAP_SNAP) y = over;
  }
  if (level) {
    const right = other.x + other.w + gap.x;
    const left = other.x - gap.x - box.w;
    if (Math.abs(box.x - right) < GAP_SNAP) x = right;
    else if (Math.abs(box.x - left) < GAP_SNAP) x = left;
  }
  return { ...box, x, y };
}

/**
 * A line as it was dragged, without what the drag put in that is left over: points twice over, and points in the
 * middle of a straight run that the line did not have before (a bend put there by hand, in `kept`, stays).
 */
export function tidied<T extends { x: number; y: number }>(points: readonly T[], kept: ReadonlySet<T>): T[] {
  const out: T[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    out.push(p);
  }
  return out.filter((p, i) => {
    if (i === 0 || i === out.length - 1 || kept.has(p)) return true;
    const a = out[i - 1];
    const b = out[i + 1];
    return !(Math.abs(a.x - p.x) < 0.01 && Math.abs(p.x - b.x) < 0.01) && !(Math.abs(a.y - p.y) < 0.01 && Math.abs(p.y - b.y) < 0.01);
  });
}
