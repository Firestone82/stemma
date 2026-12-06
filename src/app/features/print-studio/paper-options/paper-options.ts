import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DECORATION_DENSITIES, DECORATION_INKS, DecorationDensity, DecorationInk, Orientation } from '../../../core/model/types';
import { isLegacyKind } from '../../../core/poster/decoration-motifs';
import { FIT_PAPER, PAPERS, PX_PER_MM } from '../../../core/poster/paper';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';
import { SegmentOption, Segmented } from '../../../shared/segmented/segmented';
import { Switch } from '../../../shared/switch/switch';
import { PrintModel } from '../print-model';

const INK_LABELS: Readonly<Record<DecorationInk, MessageKey>> = {
  light: 'print.decorationInk.light',
  medium: 'print.decorationInk.medium',
  strong: 'print.decorationInk.strong',
};

/** The paper: its size, which way round it is, and the smaller sheets it is printed on in pieces. */
@Component({
  selector: 'stemma-paper-options',
  imports: [Segmented, Switch],
  templateUrl: './paper-options.html',
  styleUrl: './paper-options.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'studio-group', role: 'group', 'aria-labelledby': 'print-g-paper' },
})
export class PaperOptions {
  protected readonly model = inject(PrintModel);
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;

  protected readonly inks = computed<SegmentOption<DecorationInk>[]>(() => DECORATION_INKS.map((value) => ({ value, label: this.t(INK_LABELS[value]) })));

  protected readonly densities = computed<SegmentOption<DecorationDensity | 'off'>[]>(() => [
    { value: 'off', label: this.t('print.decorationDensity.off') },
    ...DECORATION_DENSITIES.map((value) => ({ value, label: this.t(`print.decorationDensity.${value}`) })),
  ]);

  protected readonly density = computed<DecorationDensity | 'off'>(() => {
    const settings = this.model.settings();
    return settings.showDecorations ? (settings.decorationDensity ?? 'normal') : 'off';
  });

  protected setDensity(density: DecorationDensity | 'off'): void {
    this.model.set({ showDecorations: density !== 'off', decorationDensity: density === 'off' || density === 'normal' ? undefined : density });
  }

  /** The page's ornaments are the first set's (a print saved before the chronicle set came): they can be swapped for the new set. */
  protected readonly classic = computed(() => {
    const settings = this.model.settings();
    if (!settings.showDecorations) return false;
    return settings.decorations ? settings.decorations.some((d) => isLegacyKind(d.kind)) : !!settings.classicDecorations;
  });

  /** The new set in place of the first one: the page places its ornaments from it afresh. */
  protected useChronicle(): void {
    this.model.set({ classicDecorations: undefined, decorations: undefined, showDecorations: true });
  }

  protected readonly papers = PAPERS;
  protected readonly fitPaper = FIT_PAPER;
  protected readonly fit = computed(() => this.model.settings().paper === FIT_PAPER);

  /** Papers smaller than the page, to print it on in pieces. */
  protected readonly sheets = computed(() => {
    const p = this.model.poster();
    if (!p) return [];
    const w = p.paper ? p.paper.widthMm : p.width / PX_PER_MM;
    const h = p.paper ? p.paper.heightMm : p.height / PX_PER_MM;
    return PAPERS.filter((s) => s.widthMm * s.heightMm < w * h * 0.95);
  });

  protected setTiles(event: Event): void {
    this.model.set({ tiles: (event.target as HTMLSelectElement).value || undefined });
  }

  protected readonly orientations = computed<SegmentOption<Orientation>[]>(() => [
    { value: 'auto', label: this.t('print.orientation.auto') },
    { value: 'portrait', label: this.t('print.orientation.portrait') },
    { value: 'landscape', label: this.t('print.orientation.landscape') },
  ]);

  protected isPaper(id: string): boolean {
    return this.model.settings().paper.toLowerCase() === id.toLowerCase();
  }

  protected setPaper(event: Event): void {
    this.model.set({ paper: (event.target as HTMLSelectElement).value });
  }
}
