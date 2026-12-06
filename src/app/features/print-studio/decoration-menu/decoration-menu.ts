import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CHRONICLE_DECORATION_KINDS, DecorationKind, DecorationPlace, LegendBox } from '../../../core/model/types';
import { MOTIFS, VARIANTS, motifOf } from '../../../core/poster/decoration-motifs';
import { naturalSize } from '../../../core/poster/decorations';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';
import { ContextMenu } from '../context-menu/context-menu';
import { DECORATION_LABELS, DecorationBox, toPlace } from '../decoration-boxes/decoration-boxes';
import { overlap, separate } from '../decoration-boxes/decoration-snap';
import { PrintModel } from '../print-model';

/** The smallest share of its own size a new ornament is drawn at to fit the open place where it is added. */
const MIN_NEW_SCALE = 0.45;
/** How far the widest new ornament reaches from its middle, as a share of the page's shorter side. */
const MAX_NEW_SPAN = 0.44;
const ADD_REACH = MAX_NEW_SPAN / 2;
/** How wide the add menu is on the screen. */
const MENU_WIDTH = 280;
/** How near the border (a share of the page's shorter side) a new ornament that can grow out of it is put onto it. */
const NEW_ROOT_SNAP = 0.08;

/**
 * The menus of the page's ornaments in the print studio: an ornament's own (mirror it, stand it on the border or
 * let it stand free, remove it), and the page's, where nothing else is under a right click (add an ornament there).
 * Any change keeps the ornaments as placed by hand (PrintSettings.decorations), until the page is let place them again.
 * Shown in the shared stemma-context-menu, which keeps it on the screen and closes it on a press outside or Escape.
 */
@Component({
  selector: 'stemma-decoration-menu',
  imports: [ContextMenu],
  templateUrl: './decoration-menu.html',
  styles: `
    .menu-row {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
    }
    .menu-row > .menu-item:first-child,
    .menu-row > .variant-label {
      flex: 1;
    }
    .menu-row > .variant-label {
      align-self: center;
    }
    .menu-row > .variant {
      flex: none;
      justify-content: center;
      width: 27px;
      padding: 0;
      color: var(--ink-2);
      font-size: var(--text-sm);
    }
    .menu-row:has(> .variant:hover, > .variant:focus-visible) > .menu-item:first-child {
      background: var(--sheet-2);
    }
    .menu-row > .variant.current {
      color: var(--focus);
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorationMenu {
  private readonly model = inject(PrintModel);
  protected readonly t = inject(I18n).t;

  /** The menu open: an ornament's (by its place in the list) or the page's (where it was asked for, as shares of the page). */
  protected readonly open = signal<{ x: number; y: number; index?: number; at?: { x: number; y: number } } | null>(null);
  /** The drawings in the add menu, by the side of the page they grow from, so ones that go together sit together. */
  protected readonly groups: readonly { label: MessageKey; kinds: DecorationKind[] }[] = [
    { label: 'print.decoration.fromSide', kinds: CHRONICLE_DECORATION_KINDS.filter((k) => MOTIFS[k].root === 'left') },
    { label: 'print.decoration.fromFoot', kinds: CHRONICLE_DECORATION_KINDS.filter((k) => MOTIFS[k].root === 'bottom') },
    { label: 'print.decoration.fromTop', kinds: CHRONICLE_DECORATION_KINDS.filter((k) => MOTIFS[k].root === 'top') },
    { label: 'print.decoration.fromAnywhere', kinds: CHRONICLE_DECORATION_KINDS.filter((k) => !MOTIFS[k].root) },
  ];
  protected readonly labels = DECORATION_LABELS;
  /** Each kind's variants, by number: the drawing itself is the first. */
  protected variantsOf(kind: DecorationKind): number[] {
    return VARIANTS[kind].map((_, i) => i);
  }

  isOpen(): boolean {
    return !!this.open();
  }

  openItem(at: { index: number; x: number; y: number }): void {
    this.open.set({ x: at.x, y: at.y, index: at.index });
  }

  /**
   * The add menu, beside where it was asked for rather than over it: as far off as the widest new ornament reaches
   * from there (on the screen, the page `page` pixels big), on whichever side has the room, so what is added shows whole.
   */
  openPage(at: { x: number; y: number; at: { x: number; y: number }; page?: { w: number; h: number } }): void {
    const short = at.page ? Math.min(at.page.w, at.page.h) : 0;
    const reach = ADD_REACH * short + 20;
    const x = at.x + reach + MENU_WIDTH <= window.innerWidth - 8 || at.x - reach - MENU_WIDTH < 8 ? at.x + reach : at.x - reach - MENU_WIDTH;
    this.open.set({ x, y: at.y - 40, at: at.at });
  }

  close(): void {
    this.open.set(null);
    this.preview.set(null);
  }

  /** The ornament the menu is for. */
  protected readonly item = computed(() => {
    const index = this.open()?.index;
    return index === undefined ? undefined : this.items()[index];
  });
  protected readonly canRoot = computed(() => {
    const item = this.item();
    return !!item && !!MOTIFS[item.kind].root;
  });
  /** Ornaments placed by hand (not by the page itself): they can be let go of. */
  protected readonly placedByHand = computed(() => !!this.model.settings().decorations);

  private items(): readonly DecorationBox[] {
    return this.model.poster()?.decorations ?? [];
  }

  private keep(list: DecorationPlace[]): void {
    this.close();
    this.model.set({ decorations: list, showDecorations: true });
  }

  protected mirror(): void {
    const index = this.open()?.index;
    this.keep(this.items().map((d, i) => toPlace(i === index ? { ...d, flip: !d.flip } : d)));
  }

  /** The ornament drawn with another of its kind's drawings, as tall as it was, where it was (clear of the others). */
  protected setVariant(variant: number): void {
    const index = this.open()?.index;
    const items = this.items();
    const poster = this.model.poster();
    const item = index === undefined ? undefined : items[index];
    if (!item || !poster) return;
    const motif = motifOf({ kind: item.kind, variant });
    const short = Math.min(poster.width, poster.height);
    const stretch = motif.stretches ? (item.stretch ?? 1) : 1;
    const w = Math.min(poster.border.w, ((motif.w / motif.h) * item.size * short * stretch) / poster.width);
    // Kept standing on the same side: a mirrored one by its right-hand edge, one on the foot by its foot.
    const grown: DecorationBox = { ...item, variant: variant || undefined, w, x: item.flip ? item.x + item.w - w : item.x };
    const next =
      this.clear(
        grown,
        items.filter((_, i) => i !== index),
      ) ?? grown;
    this.keep(items.map((d, i) => toPlace(i === index ? next : d)));
  }

  protected toggleRoot(): void {
    const index = this.open()?.index;
    this.keep(this.items().map((d, i) => toPlace(i === index ? { ...d, rooted: !d.rooted } : d)));
  }

  protected remove(): void {
    const index = this.open()?.index;
    this.keep(
      this.items()
        .filter((_, i) => i !== index)
        .map(toPlace),
    );
  }

  /** The page places the ornaments by itself again. */
  protected reset(): void {
    this.close();
    this.model.set({ decorations: undefined });
  }

  /** The add menu's choice under the pointer, drawn faintly in the preview where it would go. */
  readonly preview = signal<DecorationBox | null>(null);

  protected hover(kind: DecorationKind | null, variant = 0): void {
    this.preview.set(kind ? this.placeFor(kind, variant) : null);
  }

  /** An ornament of this kind added with its middle where the menu was asked for; near the border it grows from, on it. */
  protected add(kind: DecorationKind, variant = 0): void {
    const place = this.placeFor(kind, variant);
    if (!place) return;
    const list = (this.model.settings().showDecorations ? this.items() : []).map(toPlace);
    this.keep([...list, toPlace(place)]);
  }

  /**
   * Where an ornament of this kind goes when added from the page's menu: at its own size on this paper (a share
   * of the page's shorter side), smaller where the open place there is smaller, its shape kept; near the border it
   * grows from, standing on it.
   */
  private placeFor(kind: DecorationKind, variant = 0): DecorationBox | null {
    const at = this.open()?.at;
    const poster = this.model.poster();
    if (!at || !poster) return null;
    const short = Math.min(poster.width, poster.height);
    const motif = motifOf({ kind, variant });
    const border = poster.border;
    const aspect = motif.w / motif.h;
    const largest = Math.min(
      naturalSize(motif),
      MAX_NEW_SPAN / Math.max(1, aspect),
      (border.w * poster.width) / (short * aspect),
      (border.h * poster.height) / short,
    );
    const list = this.model.settings().showDecorations ? this.items() : [];
    let fallback: DecorationBox | null = null;
    for (let scale = 1; scale >= MIN_NEW_SCALE - 0.001; scale -= 0.05) {
      const place = this.sizedAt(kind, variant, largest * scale, at);
      fallback ??= place;
      const room = [...poster.keepClear, ...list];
      if (!room.some((r) => overlap(place, r))) return this.clear(place, list) ?? place;
    }
    // No open place there: at its own size, clear of the other ornaments at least.
    return fallback && (this.clear(fallback, list) ?? fallback);
  }

  /** An ornament of this kind `size` tall (a share of the page's shorter side) about `at`, on the border when near it. */
  private sizedAt(kind: DecorationKind, variant: number, size: number, at: { x: number; y: number }): DecorationBox {
    const poster = this.model.poster()!;
    const short = Math.min(poster.width, poster.height);
    const motif = motifOf({ kind, variant });
    const border: LegendBox = poster.border;
    const h = (size * short) / poster.height;
    const w = ((motif.w / motif.h) * size * short) / poster.width;
    const near = (gap: number, across: number) => gap * across < NEW_ROOT_SNAP * short;
    const place: DecorationBox = { kind, x: at.x - w / 2, y: at.y - h / 2, size, w, h };
    if (variant) place.variant = variant;
    if (motif.root === 'left') {
      // A bough grows from whichever side of the page is nearer.
      const right = at.x > border.x + border.w / 2;
      if (right) place.flip = true;
      if (near(right ? border.x + border.w - (place.x + w) : place.x - border.x, poster.width)) place.rooted = true;
    } else if (motif.root === 'top') {
      if (at.x > border.x + border.w / 2) place.flip = true;
      if (near(place.y - border.y, poster.height)) place.rooted = true;
    } else if (motif.root === 'bottom') {
      if (near(border.y + border.h - (place.y + h), poster.height)) place.rooted = true;
    } else if (at.x > border.x + border.w / 2) {
      place.flip = true;
    }
    const inside: DecorationBox = {
      ...place,
      x: Math.min(border.x + border.w - w, Math.max(border.x, place.x)),
      y: Math.min(border.y + border.h - h, Math.max(border.y, place.y)),
    };
    // Rooted, it stands on the border right away (as the page will draw it).
    if (inside.rooted) {
      if (motif.root === 'left') inside.x = inside.flip ? border.x + border.w - w : border.x;
      else if (motif.root === 'top') inside.y = border.y;
      else inside.y = border.y + border.h - h;
    }
    return inside;
  }

  /** An ornament pushed the shortest way off the others (along the border when it stands on it); none without room. */
  private clear(item: DecorationBox, others: readonly DecorationBox[]): DecorationBox | null {
    const border = this.model.poster()?.border ?? { x: 0, y: 0, w: 1, h: 1 };
    const root = item.rooted ? motifOf(item).root : null;
    const at = { ...item, ...separate(item, others, border, { x: root !== 'left', y: root === 'left' || !root }) };
    return others.some((o) => overlap(at, o)) ? null : at;
  }
}
