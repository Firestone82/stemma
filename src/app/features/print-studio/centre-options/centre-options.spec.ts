import { TestBed } from '@angular/core/testing';
import { sampleDocument } from '../../../core/model/sample';
import { savePrintFor } from '../../../core/model/operations';
import { DEFAULT_PRINT, PrintSettings } from '../../../core/model/types';
import { TreeStore } from '../../../core/store/tree-store';
import { I18n } from '../../../i18n/i18n';
import { PrintModel } from '../print-model';
import { CentreOptions } from './centre-options';

const settings = (patch: Partial<PrintSettings>): PrintSettings => ({ ...DEFAULT_PRINT, ...patch });

describe('CentreOptions', () => {
  it('restores a saved multi-family print from the profile picker in one selection', async () => {
    TestBed.inject(I18n).setLanguage('en');
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    const [first, second] = model.familyChoices().filter((family) => family.key);
    const families = [first.key, second.key];
    store.load(savePrintFor(store.doc(), settings({ centerId: null, families, paper: 'A2', added: ['I1'] })));
    model.chooseMiddle('');

    const fixture = TestBed.createComponent(CentreOptions);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const profile = el.querySelector<HTMLButtonElement>('[aria-labelledby="print-family-profiles"] button')!;
    expect(profile.textContent?.trim()).toBe(`${first.label} & ${second.label}`);
    profile.click();
    await fixture.whenStable();

    expect(model.settings()).toMatchObject({ families, paper: 'A2', added: ['I1'] });
    expect(el.querySelectorAll('.chips[aria-label="Families"] .chip')).toHaveLength(2);
  });

  it('marks people, partners and the whole family that have print settings saved', async () => {
    TestBed.inject(I18n).setLanguage('en');
    const store = TestBed.inject(TreeStore);
    let doc = savePrintFor(sampleDocument(), settings({ centerId: 'I4', partnerId: 'I5', paper: 'A1' }));
    store.load(doc);
    TestBed.inject(PrintModel).chooseMiddle('I4');

    const fixture = TestBed.createComponent(CentreOptions);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    // Nothing saved for the whole family yet.
    expect(el.querySelector('stemma-segmented .mark')).toBeNull();
    // The one in the middle has saved settings: marked on the picker itself.
    expect(el.querySelector('button#print-center .mark')?.getAttribute('aria-label')).toBe('Print settings saved');

    el.querySelector<HTMLButtonElement>('button#print-center')!.click();
    await fixture.whenStable();
    const marked = [...el.querySelectorAll('li[role="option"]')].filter((li) => li.querySelector('.mark')).map((li) => li.id);
    const ids = TestBed.inject(PrintModel)
      .people()
      .map((p) => p.id);
    // Both partners of the couple, and nobody else.
    expect(marked.map((id) => ids[Number(id.split('-').pop())]).sort()).toEqual(['I4', 'I5']);

    el.querySelector<HTMLButtonElement>('button#print-center')!.click();
    // The partner picker marks I5 beside I4, not "Nobody".
    el.querySelector<HTMLButtonElement>('button#print-partner')!.click();
    await fixture.whenStable();
    const partners = [...el.querySelectorAll('li[role="option"]')].map((li) => [li.textContent?.trim(), !!li.querySelector('.mark')]);
    expect(partners.filter(([, m]) => m).map(([name]) => name)).toEqual([partners[0][0]]);
    expect(partners.at(-1)).toEqual(['Nobody', false]);

    doc = savePrintFor(store.doc(), settings({ centerId: null, paper: 'A2' }));
    store.load(doc);
    await fixture.whenStable();
    expect(el.querySelector('stemma-segmented .mark')?.closest('button')?.textContent?.trim()).toBe('Target family');
  });
});
