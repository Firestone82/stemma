import { isHolderKey } from '../../core/layout/moves';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { I18n } from '../../i18n/i18n';
import { UiState } from '../../state/ui-state';
import { Icon } from '../../shared/icon/icon';
import { Scroll } from '../../shared/scroll/scroll';
import { HistoryButtons } from '../top-bar/history-buttons/history-buttons';
import { CardOptions } from './card-options/card-options';
import { CentreOptions } from './centre-options/centre-options';
import { DecorationMenu } from './decoration-menu/decoration-menu';
import { NamesOptions } from './names-options/names-options';
import { OutputActions } from './output-actions/output-actions';
import { PaperOptions } from './paper-options/paper-options';
import { Addable } from '../../core/poster/scope';
import { SiblingPlan } from '../../core/model/types';
import { MessageKey } from '../../i18n/locales';
import { PrintModel } from './print-model';
import { BoxesPlaced, CardMenuAsk, LineMenuAsk, PrintPreview, placedSettings } from './print-preview/print-preview';
import { ContextMenu } from './context-menu/context-menu';
import { PreviewWindow } from './preview-window/preview-window';
import { ReachOptions } from './reach-options/reach-options';
import { TitleOptions } from './title-options/title-options';

/** The settings are never narrower than this. */
const MIN_CONTROLS = 550;
/** Around the page in the preview: its padding left and right, and above and below with the gap and the summary line under it. */
const PREVIEW_PAD_X = 56;
const PREVIEW_PAD_Y = 24 + 14 + 12 + 22;

/**
 * Print and export, as a page of its own (at #/print, see PrintRoute) in
 * place of the chart: the page as large as the window's height allows on the
 * left, and on the right, taking all the width the page does not need, the
 * print style, who is in the middle, how far the tree reaches, what the cards
 * show and the paper; Print and the files in the bar at the top. The page can
 * have a window of its own (PreviewWindow); the settings then take the whole
 * width.
 */
@Component({
  selector: 'stemma-print-studio',
  imports: [
    Scroll,
    Icon,
    ContextMenu,
    HistoryButtons,
    PrintPreview,
    CentreOptions,
    ReachOptions,
    CardOptions,
    PaperOptions,
    TitleOptions,
    NamesOptions,
    OutputActions,
    DecorationMenu,
  ],
  templateUrl: './print-studio.html',
  styleUrl: './print-studio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()', '(document:pointerdown)': 'onPointerDown($event)' },
})
export class PrintStudio {
  protected readonly model = inject(PrintModel);
  protected readonly preview = inject(PreviewWindow);
  protected readonly t = inject(I18n).t;
  private readonly ui = inject(UiState);

  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private readonly previewPane = viewChild(PrintPreview);
  private readonly decorationMenu = viewChild(DecorationMenu);
  private readonly bodySize = signal({ width: 0, height: 0 });

  /** How wide the page's column is: as wide as the page is at the full height, leaving the settings the rest. */
  protected readonly previewWidth = computed(() => {
    const { width, height } = this.bodySize();
    const p = this.model.poster();
    if (!width || !height) return undefined;
    const ratio = p?.width && p.height ? p.width / p.height : 1.414;
    const ideal = Math.max(0, height - PREVIEW_PAD_Y) * ratio + PREVIEW_PAD_X;
    return Math.round(Math.max(0, Math.min(width - MIN_CONTROLS, ideal)));
  });

  constructor() {
    effect(() => untracked(() => this.model.loadFonts()));
    effect((onCleanup) => {
      const el = this.body().nativeElement;
      const observer = new ResizeObserver(([entry]) => {
        const box = entry.contentRect;
        this.bodySize.set({ width: box.width, height: box.height });
      });
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Escape leaves the page, unless a dialog is open over it; zoomed into the preview, it first goes back to the whole page. */
  /** The menu of a card in the page (right click): who it is, bringing their family onto the print, and leaving them out. */
  protected readonly menu = signal<{ id: string; name: string; x: number; y: number; selected: string[] } | null>(null);
  /** The menu of the families' names' box in the page (right click): where it stands. */
  protected readonly boxMenu = signal<{ x: number; y: number } | null>(null);
  /** The menu of a line in the page (right click): its bends, where it comes into its card, leaving out who hangs on it. */
  protected readonly lineMenu = signal<LineMenuAsk | null>(null);

  /** The help on working with the page preview: selecting, moving, snapping, menus and keys. */
  protected openHelp(): void {
    this.closeMenus();
    this.ui.dialog.set({ kind: 'print-help' });
  }

  /** Every menu on the page closed: another one opens, or a press fell outside them. */
  protected closeMenus(): void {
    this.menu.set(null);
    this.boxMenu.set(null);
    this.lineMenu.set(null);
    this.decorationMenu()?.close();
  }

  /** An ornament's menu (right click on it). */
  protected openDecorationMenu(at: { index: number; x: number; y: number }): void {
    this.closeMenus();
    this.decorationMenu()?.openItem(at);
  }

  /** The page's own menu (right click on nothing else): adding an ornament there. */
  protected openPageMenu(at: { x: number; y: number; at: { x: number; y: number }; page: { w: number; h: number } }): void {
    this.closeMenus();
    this.decorationMenu()?.openPage(at);
  }

  protected openBoxMenu(at: { x: number; y: number }): void {
    this.closeMenus();
    this.boxMenu.set(at);
  }

  protected openLineMenu(ask: LineMenuAsk): void {
    this.closeMenus();
    this.lineMenu.set(ask);
  }

  /** The line of the menu led as it says (a bend put on or taken off), or (null) by the layout again. */
  protected lineBend(points: { x: number; y: number }[] | null): void {
    const l = this.lineMenu();
    this.lineMenu.set(null);
    if (!l) return;
    if (points && points.length > 2) this.model.bendLine(l.key, points);
    else this.model.unbend(l.key);
  }

  protected lineUnbend(): void {
    const l = this.lineMenu();
    this.lineMenu.set(null);
    if (l) this.model.unbend(l.key);
  }

  protected lineUnend(): void {
    const l = this.lineMenu();
    this.lineMenu.set(null);
    if (l) this.model.setLineEnd(l.key, null);
  }

  /** Everyone who hangs on the line of the menu (and the lines sharing its stretch) left out of the print. */
  protected lineCut(): void {
    const l = this.lineMenu();
    this.lineMenu.set(null);
    if (l) this.model.omitBranch(l.cuts);
  }

  /** The names' box as small as what is in it. */
  protected fitNamesBox(): void {
    this.boxMenu.set(null);
    this.previewPane()?.fitNamesBox();
  }

  /** The names keep a place of their own that no card stands on, or give it up to the cards. */
  protected toggleNamesBlock(): void {
    this.boxMenu.set(null);
    this.model.set({ legendBlocks: !this.model.settings().legendBlocks });
  }

  /** The names' box back where the page puts it by itself. */
  protected resetNamesBox(): void {
    this.boxMenu.set(null);
    this.model.stage({ legendBox: undefined, legendAnchor: undefined });
  }

  protected openMenu(at: CardMenuAsk): void {
    this.closeMenus();
    const name = isHolderKey(at.personId) ? this.t('print.menu.holder') : this.model.nameOf(at.personId);
    this.menu.set({ id: at.personId, name, x: at.x, y: at.y, selected: at.selected });
  }

  /** How many cards are selected with the menu's card, when more than it: they can be left out together. */
  protected readonly menuOthers = computed(() => {
    const m = this.menu();
    const centre = this.model.centerId();
    const ids = m?.selected.filter((id) => id !== centre && !isHolderKey(id)) ?? [];
    return m && m.selected.length > 1 && ids.length ? ids.length : 0;
  });

  protected hideSelected(): void {
    const m = this.menu();
    this.menu.set(null);
    const centre = this.model.centerId();
    for (const id of m?.selected ?? []) if (id !== centre && !isHolderKey(id)) this.model.omit(id);
  }

  /** The title or the families' names placed by hand in the page (or put back): waiting, with the other changes that wait, until applied. */
  protected placeBoxes(placed: BoxesPlaced): void {
    this.model.stage(placedSettings(placed));
  }

  /** How the names are drawn into a box being changed: as they will be once what waits is applied. */
  protected readonly namesStyle = computed(() => {
    const v = this.model.view();
    const p = this.model.poster();
    // A size typed in is that size, otherwise as the page sizes them: never as big as the box, which only lays them out.
    return { align: v.legendAlign ?? 'center', cm: v.legendSize ?? p?.lettering.autoLegendCm } as const;
  });

  /** Whether the menu's card has been moved by hand. */
  protected readonly menuMoved = computed(() => {
    const m = this.menu();
    return !!m && !!this.model.settings().moves?.[m.id];
  });

  /** Who each of the menu's choices would bring onto the print, with how many; none when it would bring nobody. */
  protected readonly menuAdd = computed(() => {
    const m = this.menu();
    if (!m || isHolderKey(m.id)) return [];
    const ids = this.model.addable(m.id);
    const labels: Record<Addable, MessageKey> = { parents: 'print.menu.addParents', siblings: 'print.menu.addSiblings', family: 'print.menu.addFamily' };
    // A choice that brings no more than the one before it is left out.
    const seen = new Set<string>();
    return (['parents', 'siblings', 'family'] as const)
      .map((what) => {
        const count = ids[what].length;
        const more = ids[what].some((id) => !seen.has(id));
        for (const id of ids[what]) seen.add(id);
        return { what, label: labels[what], count, more };
      })
      .filter((c) => c.count > 0 && c.more);
  });

  protected add(what: Addable): void {
    const m = this.menu();
    this.menu.set(null);
    if (m) this.model.add(m.id, what);
  }

  protected flip(): void {
    const m = this.menu();
    this.menu.set(null);
    if (m) this.model.flip(m.id);
  }

  /** The brothers and sisters the menu's card stands among, when they can be stood in a row or a column. */
  protected readonly menuSiblings = computed(() => {
    const m = this.menu();
    return m && !isHolderKey(m.id) ? this.model.siblingsOf(m.id) : undefined;
  });

  protected arrangeSiblings(plan: SiblingPlan | undefined): void {
    const sib = this.menuSiblings();
    this.menu.set(null);
    if (sib) this.model.arrangeSiblings(sib.familyId, plan);
  }

  /** Whether the menu is that of a question-mark card (parents nobody has entered): it can only be moved, or put back. */
  protected readonly menuHolder = computed(() => isHolderKey(this.menu()?.id ?? ''));

  protected unmove(): void {
    const m = this.menu();
    this.menu.set(null);
    if (m) this.model.unmove(m.id);
  }

  /** A press anywhere but in a menu closes it. */
  protected onPointerDown(event: PointerEvent): void {
    if (!(event.target as Element | null)?.closest('.card-menu')) this.closeMenus();
  }

  protected hide(personId: string): void {
    this.menu.set(null);
    this.model.omit(personId);
  }

  protected onEscape(): void {
    if (this.menu() || this.boxMenu() || this.lineMenu() || this.decorationMenu()?.isOpen()) {
      this.closeMenus();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    const preview = this.previewPane();
    // Then what is selected on the page.
    if (preview?.clearSelection()) return;
    // What waits to be applied is forgotten first; then the closer look; then the studio.
    if (this.model.discardStaged()) return;
    if (preview?.zoomedIn()) preview.resetZoom();
    else this.model.close();
  }
}
