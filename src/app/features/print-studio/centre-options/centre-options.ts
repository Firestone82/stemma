import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GAP_PERCENT } from '../../../core/model/types';
import { LAYOUT, TIGHT_LAYOUT } from '../../../core/layout/types';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';
import { Icon } from '../../../shared/icon/icon';
import { SearchOption, SearchSelect } from '../../../shared/search-select/search-select';
import { SegmentOption, Segmented } from '../../../shared/segmented/segmented';
import { Switch } from '../../../shared/switch/switch';
import { printFamilyKey, savedPrintForCouple, savedPrintForFamilies, savedPrintOf } from '../../../core/model/operations';
import { PrintModel } from '../print-model';
import { TreeStore } from '../../../core/store/tree-store';

type ArrangeKey = 'tight' | 'fill' | 'stackCouples' | 'amidPartners';

const ARRANGEMENT: readonly { key: ArrangeKey; label: MessageKey; hint: MessageKey }[] = [
  { key: 'tight', label: 'print.tight', hint: 'print.tightHint' },
  { key: 'fill', label: 'print.fill', hint: 'print.fillHint' },
  { key: 'stackCouples', label: 'print.stackCouples', hint: 'print.stackCouplesHint' },
  { key: 'amidPartners', label: 'print.amidPartners', hint: 'print.amidPartnersHint' },
];

/** Who stands in the middle of the page, with which partner, and how the families are arranged around them. */
@Component({
  selector: 'stemma-centre-options',
  imports: [Switch, SearchSelect, Segmented, Icon],
  templateUrl: './centre-options.html',
  styleUrl: './centre-options.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'studio-group', role: 'group', 'aria-labelledby': 'print-g-middle' },
})
export class CentreOptions {
  protected readonly model = inject(PrintModel);
  protected readonly t = inject(I18n).t;

  private readonly store = inject(TreeStore);

  /** The symbol by someone (or a couple) print settings were saved for, so they stand out when searching. */
  private readonly savedMark = computed(() => ({ icon: 'printer', label: this.t('print.hasSaved') }));

  /** Everyone, for the person in the middle; marked when choosing them brings back saved settings. */
  protected readonly people = computed<SearchOption[]>(() => {
    const doc = this.store.doc();
    const mark = this.savedMark();
    return this.model.people().map((p) => ({ id: p.id, label: p.name, detail: p.dates, mark: savedPrintOf(doc, p.id) ? mark : undefined }));
  });

  protected readonly modes = computed<SegmentOption<boolean>[]>(() => {
    const families = this.model.wholeFamily() ? this.model.settings().families : undefined;
    return [
      { value: false, label: this.t('print.mode.couple') },
      {
        value: true,
        label: this.t('print.mode.target'),
        mark: savedPrintForFamilies(this.store.doc(), families) ? this.savedMark() : undefined,
      },
    ];
  });

  /** The person last in the middle, to go back to when the whole family is switched off. */
  private readonly lastMiddle = signal('');

  protected readonly familyProfiles = computed(() => {
    const labels = new Map(this.model.familyChoices().map((f) => [f.key, f.label]));
    return (this.store.doc().savedPrints ?? [])
      .filter((print) => print.centerId === null)
      .map((print) => {
        const families = print.families ?? [];
        return {
          id: printFamilyKey(families),
          label: families.length
            ? families.map((key) => (key ? (labels.get(key) ?? key) : this.t('overview.noSurname'))).join(' & ')
            : this.t('print.familiesAll'),
          families,
        };
      });
  });

  /** Families not chosen yet, to add one to the whole family print. */
  protected readonly familyOptions = computed<SearchOption[]>(() => {
    const doc = this.store.doc();
    const mark = this.savedMark();
    const chosen = new Set(this.model.settings().families ?? []);
    return this.model
      .familyChoices()
      .filter((f) => !chosen.has(f.key))
      .map((f) => ({
        id: f.key,
        label: f.label || this.t('overview.noSurname'),
        detail: String(f.count),
        mark: savedPrintForFamilies(doc, [...chosen, f.key]) ? mark : undefined,
      }));
  });

  /** People not on the print yet, to bring onto it. */
  protected readonly memberOptions = computed<SearchOption[]>(() => {
    const shown = new Set(this.model.poster()?.shown ?? []);
    const added = new Set(this.model.settings().added ?? []);
    return this.model
      .people()
      .filter((p) => !shown.has(p.id) && !added.has(p.id))
      .map((p) => ({ id: p.id, label: p.name, detail: p.dates }));
  });

  protected setWhole(on: boolean): void {
    if (on) {
      this.lastMiddle.set(this.model.middleId());
      this.model.chooseMiddle('');
    } else {
      this.model.chooseMiddle(this.lastMiddle() || this.store.doc().meta.homePersonId || this.model.people()[0]?.id || '');
    }
  }

  protected readonly targetCoupleOptions = computed(() => [{ id: '', label: this.t('print.targetCouple.none') }, ...this.model.targetCouples()]);

  protected readonly targetCouple = computed(() => {
    const id = this.model.settings().targetCoupleId;
    return this.model.targetCouples().some((couple) => couple.id === id) ? id : '';
  });

  protected chooseTargetCouple(id: string): void {
    this.model.set({ targetCoupleId: id || undefined });
  }

  protected addMember(id: string): void {
    this.model.addPerson(id);
  }

  /** The partners of the one in the middle, and nobody; marked where settings were saved for that couple. */
  protected readonly partners = computed<SearchOption[]>(() => {
    const doc = this.store.doc();
    const middle = this.model.middleId();
    const mark = this.savedMark();
    const kept = (partnerId: string | null) => (middle && savedPrintForCouple(doc, middle, partnerId) ? mark : undefined);
    return [...this.model.partners().map((p) => ({ id: p.id, label: p.label, mark: kept(p.id) })), { id: '', label: this.t('print.nobody'), mark: kept(null) }];
  });

  protected readonly range = GAP_PERCENT;

  /**
   * The gap between cards and the room round lines, in hundredths of a card's width; empty for what the page
   * takes (shown in the field), which is less with `tight`.
   */
  protected readonly gaps = computed(() => {
    const s = this.model.settings();
    const base = { ...LAYOUT, ...(s.tight ? TIGHT_LAYOUT : {}) };
    const auto = (v: number) => String(Math.round((v / LAYOUT.cardWidth) * 1000) / 10);
    return [
      { key: 'cardGap' as const, label: 'print.cardGap' as const, value: s.cardGap, auto: auto(base.siblingGap) },
      { key: 'lineGap' as const, label: 'print.lineGap' as const, value: s.lineGap, auto: auto(base.stem) },
    ];
  });

  protected setGap(key: 'cardGap' | 'lineGap', event: Event): void {
    const raw = (event.target as HTMLInputElement).value.replace(',', '.').trim();
    const v = Number(raw);
    this.model.set({ [key]: raw && Number.isFinite(v) ? Math.min(GAP_PERCENT.max, Math.max(GAP_PERCENT.min, v)) : undefined });
  }

  protected readonly arrangement = computed(() => ARRANGEMENT.map((o) => ({ ...o, on: this.model.settings()[o.key] })));

  /** The other arrangements of the tree that come out about as well (when the page has any), to pick between. */
  protected readonly layouts = computed(() => {
    const p = this.model.poster();
    if (!p || p.layouts.length < 2) return [];
    // Cards come out in proportion to the ratio: what the drawn layout gives, scaled to each of the others.
    const base = p.layouts[p.layoutChoice].ratio;
    return p.layouts.map((l, i) => ({
      i,
      percent: Math.round(l.ratio * 100),
      on: i === p.layoutChoice,
      w: Math.round((p.cardMm.w * l.ratio) / base),
      h: Math.round((p.cardMm.h * l.ratio) / base),
    }));
  });

  protected pick(choice: number): void {
    this.model.set({ layoutChoice: choice || undefined });
  }

  protected arrange(key: ArrangeKey, on: boolean): void {
    this.model.set({ [key]: on });
  }

  protected setCenter(id: string): void {
    this.model.chooseMiddle(id);
  }

  protected setPartner(id: string): void {
    this.model.choosePartner(id ? id : null);
  }

  /** Couples on the print its layout could be shared with; marked where they have a print saved of their own (sharing replaces it). */
  protected readonly shareOptions = computed<SearchOption[]>(() => {
    const mark = this.savedMark();
    return this.model.shareChoices().map((c) => ({ id: c.id, label: c.label, mark: c.kept ? mark : undefined }));
  });

  protected share(familyId: string): void {
    if (familyId) this.model.shareWith(familyId);
  }

  /** Who the kept settings are for: the person in the middle, with their partner when the page shows one. */
  protected readonly savedName = computed(() => this.model.savedNames().join(' & '));

  /** The partner goes to the middle, and the person in the middle becomes the partner. */
  protected swap(): void {
    const centerId = this.model.centerId();
    const partnerId = this.model.poster()?.partnerId;
    if (centerId && partnerId) this.model.set({ centerId: partnerId, partnerId: centerId });
  }
}
