import { TestBed } from '@angular/core/testing';
import { sampleDocument } from '../../core/model/sample';
import { forgetPrintFor, savePrintFor, savedPrintForCouple, savedPrintForFamilies, savedPrintOf, updatePrint } from '../../core/model/operations';
import { DEFAULT_PRINT, PrintSettings } from '../../core/model/types';
import { TreeStore } from '../../core/store/tree-store';
import { parseTree } from '../../core/xml/parser';
import { serializeTree } from '../../core/xml/serializer';
import { PosterResult } from '../../core/poster/poster';
import { ChartModel } from '../../state/chart-model';
import { DocumentActions } from '../../state/document-actions';
import { Shortcuts } from '../../state/shortcuts';
import { I18n } from '../../i18n/i18n';
import { UiState } from '../../state/ui-state';
import { PrintModel } from './print-model';

const settings = (patch: Partial<PrintSettings>): PrintSettings => ({ ...DEFAULT_PRINT, ...patch });

describe('print settings saved for a person', () => {
  it('keeps one for each person, the last saved', () => {
    let doc = savePrintFor(sampleDocument(), settings({ centerId: 'I3', paper: 'A1' }));
    doc = savePrintFor(doc, settings({ centerId: 'I5', paper: 'A2' }));
    doc = savePrintFor(doc, settings({ centerId: 'I3', paper: 'A0' }));
    expect(doc.savedPrints?.map((s) => [s.centerId, s.paper])).toEqual([
      ['I5', 'A2'],
      ['I3', 'A0'],
    ]);
    doc = forgetPrintFor(forgetPrintFor(doc, savedPrintOf(doc, 'I3')!), savedPrintOf(doc, 'I5')!);
    expect(doc.savedPrints).toBeUndefined();
  });

  it('belong to the couple: either partner finds them, and saving for one replaces what was kept for the other', () => {
    let doc = savePrintFor(sampleDocument(), settings({ centerId: 'I3', partnerId: 'I4', paper: 'A1' }));
    expect(savedPrintOf(doc, 'I4')?.paper).toBe('A1');
    expect(savedPrintOf(doc, 'I3')?.paper).toBe('A1');
    doc = savePrintFor(doc, settings({ centerId: 'I4', partnerId: 'I3', paper: 'A2' }));
    expect(doc.savedPrints).toHaveLength(1);
    expect(savedPrintOf(doc, 'I3')?.paper).toBe('A2');
    expect(forgetPrintFor(doc, savedPrintOf(doc, 'I3')!).savedPrints).toBeUndefined();
  });

  it('are kept for each couple: someone married twice has one for each marriage', () => {
    // Bruno (B) divorced from Irena (I), married to Vera (V).
    let doc = savePrintFor(sampleDocument(), settings({ centerId: 'B', partnerId: 'I', paper: 'A1' }));
    doc = savePrintFor(doc, settings({ centerId: 'V', partnerId: 'B', paper: 'A2' }));
    expect(doc.savedPrints).toHaveLength(2);
    expect(savedPrintForCouple(doc, 'B', 'I')?.paper).toBe('A1');
    expect(savedPrintForCouple(doc, 'I', 'B')?.paper).toBe('A1');
    expect(savedPrintForCouple(doc, 'B', 'V')?.paper).toBe('A2');
    // Saving again for one couple leaves the other's alone.
    doc = savePrintFor(doc, settings({ centerId: 'B', partnerId: 'V', paper: 'A0' }));
    expect(doc.savedPrints?.map((s) => s.paper).sort()).toEqual(['A0', 'A1']);
    doc = forgetPrintFor(doc, savedPrintForCouple(doc, 'V', 'B')!);
    expect(doc.savedPrints?.map((s) => s.paper)).toEqual(['A1']);
  });

  it('are written into the file and read back, for people still in the tree', () => {
    let doc = savePrintFor(sampleDocument(), settings({ centerId: 'I3', paper: 'A1', title: 'For Anna', moves: { I4: { x: 10, y: -5 } } }));
    doc = savePrintFor(doc, settings({ centerId: 'nobody-here', paper: 'A2' }));
    const xml = serializeTree(doc);
    expect(xml).toContain('<savedPrints>');
    const back = parseTree(xml).doc;
    expect(back.savedPrints).toHaveLength(1);
    expect(back.savedPrints?.[0]).toEqual(doc.savedPrints?.[0]);
    // The print as it is stays as it was.
    expect(back.print).toEqual(doc.print);
  });

  it('come back when that person is chosen for the middle, and can be saved again or forgotten', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(updatePrint(sampleDocument(), { paper: 'A3' }));
    model.chooseMiddle('I3');
    expect(model.saved()).toBeUndefined();
    model.set({ paper: 'A1', showFrame: false });
    model.saveForMiddle(false);
    expect(model.saved()?.paper).toBe('A1');
    expect(model.savedDiffers()).toBe(false);

    // Someone else, with nothing saved: every setting as it was before anything was chosen.
    model.chooseMiddle('I5');
    expect([store.doc().print?.centerId, store.doc().print?.paper, store.doc().print?.showFrame]).toEqual(['I5', DEFAULT_PRINT.paper, DEFAULT_PRINT.showFrame]);
    model.set({ paper: 'A4', showFrame: true });

    // Back to the first: their settings again.
    model.chooseMiddle('I3');
    expect([store.doc().print?.paper, store.doc().print?.showFrame]).toEqual(['A1', false]);

    model.set({ paper: 'A2' });
    expect(model.savedDiffers()).toBe(true);
    model.useSaved();
    expect(store.doc().print?.paper).toBe('A1');
    model.forgetSaved();
    expect(model.saved()).toBeUndefined();
  });
});

describe('print settings saved for a couple in the studio', () => {
  it('come back when the partner is chosen for the middle', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    model.chooseMiddle('I22');
    model.set({ partnerId: 'I26', paper: 'A1' });
    model.saveForMiddle(false);
    expect(model.savedNames()).toHaveLength(2);
    model.chooseMiddle('I3');
    model.set({ paper: 'A4' });
    model.chooseMiddle('I26');
    expect([store.doc().print?.paper, store.doc().print?.centerId, store.doc().print?.partnerId]).toEqual(['A1', 'I22', 'I26']);
    expect(model.saved()?.paper).toBe('A1');
    model.forgetSaved();
    expect(store.doc().savedPrints).toBeUndefined();
  });
});

describe('print settings saved with the title and the families names placed by hand', () => {
  it('keeps what still waits to be applied, and brings it back', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    // In English, whatever language another test left the app in.
    TestBed.inject(I18n).setLanguage('en');
    store.load(sampleDocument());
    model.chooseMiddle('I3');
    model.set({ title: 'For Anna', subtitle: 'Her family', titleNote: 'Christmas 2026' });
    const box = { x: 0.6, y: 0.7, w: 0.3, h: 0.2 };
    model.stage({ legendBox: box, legendAlign: 'top', legendSize: 0.8, titleSize: 2.4, titleAnchor: 'top-left', legendGap: 1 });
    expect(model.savedDiffers()).toBe(false);
    model.saveForMiddle(false);
    const kept = model.saved()!;
    expect([
      kept.title,
      kept.subtitle,
      kept.titleNote,
      kept.legendBox,
      kept.legendAlign,
      kept.legendSize,
      kept.titleSize,
      kept.titleAnchor,
      kept.legendGap,
    ]).toEqual(['For Anna', 'Her family', 'Christmas 2026', box, 'top', 0.8, 2.4, 'top-left', 1]);
    expect(model.waiting()).toBe(false);

    // Moved again without applying: that is a change from what is kept.
    model.stage({ legendBox: { x: 0, y: 0, w: 0.2, h: 0.2 } });
    expect(model.savedDiffers()).toBe(true);

    model.chooseMiddle('I5');
    model.set({ title: undefined, legendSize: undefined, titleSize: undefined, legendBox: undefined });
    model.chooseMiddle('I3');
    const print = store.doc().print!;
    expect([print.title, print.legendBox, print.legendSize, print.titleSize]).toEqual(['For Anna', box, 0.8, 2.4]);
    expect(model.waiting()).toBe(false);
  });
});

describe('Ctrl+S in the print studio', () => {
  it('saves the print for the couple in the middle, not the file', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    const ui = TestBed.inject(UiState);
    store.load(sampleDocument());
    model.chooseMiddle('I3');
    model.set({ paper: 'A1' });
    model.stage({ titleSize: 2 });
    ui.printOpen.set(true);
    const saveFile = vi.spyOn(TestBed.inject(DocumentActions), 'saveXml').mockResolvedValue();
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
    TestBed.inject(Shortcuts).handle(event);
    expect(event.defaultPrevented).toBe(true);
    expect([model.saved()?.paper, model.saved()?.titleSize]).toEqual(['A1', 2]);
    // And the file saved with them in it.
    expect(saveFile).toHaveBeenCalledTimes(1);
    ui.printOpen.set(false);
  });
});

describe('print settings kept without naming the partner', () => {
  it('are found from the partner too (kept before couples shared them)', () => {
    // I22 and I26 are a couple in the sample; the page chose the partner, so none was named.
    const doc = savePrintFor(sampleDocument(), settings({ centerId: 'I22', paper: 'A1' }));
    expect(savedPrintOf(doc, 'I26')?.paper).toBe('A1');
    expect(savedPrintOf(doc, 'I3')).toBeUndefined();
  });

  it('the person chosen shows at once, before the page is drawn for them', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    model.chooseMiddle('I5');
    expect(model.middleId()).toBe('I5');
  });
});

describe('print settings for someone with two partners in the studio', () => {
  it('keeps one for each couple and brings back the one for the partner chosen', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    // I11 had two partners: I14 and I15.
    model.chooseMiddle('I11');
    model.choosePartner('I14');
    model.set({ paper: 'A1' });
    model.saveForMiddle(false);
    model.choosePartner('I15');
    // Nothing kept for this couple: only the partner changed.
    expect(model.saved()).toBeUndefined();
    expect(store.doc().print?.paper).toBe('A1');
    model.set({ paper: 'A2' });
    model.saveForMiddle(false);
    expect(store.doc().savedPrints).toHaveLength(2);

    model.choosePartner('I14');
    expect(store.doc().print?.paper).toBe('A1');
    expect(model.savedNames()).toHaveLength(2);
    model.choosePartner('I15');
    expect(store.doc().print?.paper).toBe('A2');
    model.forgetSaved();
    expect(store.doc().savedPrints?.map((s) => s.partnerId)).toEqual(['I14']);
  });
});

describe('print settings for the whole family', () => {
  it('keeps independent presets for the same families in any order, including people without a surname', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    const [first, second] = model.familyChoices().filter((f) => f.key);
    model.chooseMiddle('');
    model.set({ paper: 'A0' });
    model.saveForMiddle(false);

    model.toggleFamily(first.key);
    expect(model.saved()).toBeUndefined();
    model.set({ paper: 'A1' });
    model.saveForMiddle(false);
    model.toggleFamily(second.key);
    expect(model.saved()).toBeUndefined();
    model.set({ paper: 'A2', showDecorations: true, decorationInk: 'strong' });
    model.addPerson('I1');
    model.saveForMiddle(false);

    model.clearFamilies();
    expect(model.settings().paper).toBe('A0');
    model.toggleFamily(second.key);
    model.toggleFamily(first.key);
    expect(model.settings()).toMatchObject({ paper: 'A2', decorationInk: 'strong', added: ['I1'] });
    expect(model.savedDiffers()).toBe(false);
    model.clearAdded();
    expect(model.settings().added).toBeUndefined();

    model.clearFamilies();
    model.toggleFamily('');
    model.set({ paper: 'A4' });
    model.saveForMiddle(false);
    const back = parseTree(serializeTree(store.doc())).doc;
    expect(back.print?.families).toEqual(['']);
    expect(savedPrintForFamilies(back, [''])?.paper).toBe('A4');
    expect(savedPrintForFamilies(back, [second.key, first.key])?.paper).toBe('A2');
    expect(savedPrintForFamilies(back, [first.key])?.paper).toBe('A1');
    expect(savedPrintForFamilies(back)?.paper).toBe('A0');

    model.forgetSaved();
    expect(store.doc().savedPrints).toHaveLength(3);
    expect(savedPrintForFamilies(store.doc(), [''])).toBeUndefined();
  });

  it('print everyone with nobody in the middle, kept in the file and brought back when the whole family is chosen', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    model.chooseMiddle('I3');
    model.set({ paper: 'A4', ancestors: 1 });
    model.chooseMiddle('');
    expect(model.wholeFamily()).toBe(true);
    expect([store.doc().print?.centerId, store.doc().print?.paper]).toEqual([null, DEFAULT_PRINT.paper]);
    expect([model.middleId(), model.centerId()]).toEqual(['', '']);
    // Nobody beside anybody.
    model.choosePartner('I4');
    expect(store.doc().print?.partnerId).toBeUndefined();

    model.set({ paper: 'A0' });
    model.saveForMiddle(false);
    expect(model.saved()?.centerId).toBeNull();
    expect(model.saved()?.partnerId).toBeUndefined();
    expect(model.savedNames()).toEqual(['the whole family']);

    model.chooseMiddle('I3');
    expect(store.doc().print?.paper).toBe(DEFAULT_PRINT.paper);
    model.chooseMiddle('');
    expect([store.doc().print?.centerId, store.doc().print?.paper]).toEqual([null, 'A0']);

    const back = parseTree(serializeTree(store.doc())).doc;
    expect(back.print?.centerId).toBeNull();
    expect(back.savedPrints?.map((s) => [s.centerId, s.paper])).toEqual([[null, 'A0']]);
    expect(savedPrintOf(back, null)?.paper).toBe('A0');
  });
});

describe('the Word document of a print', () => {
  it('sets out the families of everyone on the page, with no need to choose them again', async () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    const keyOf = TestBed.inject(ChartModel).familyKeyOf;
    store.load(sampleDocument());
    const shown = ['I3', 'I4', 'I22', 'I26'];
    model.poster.set({ shown } as unknown as PosterResult);
    const families = [...new Set(shown.map((id) => keyOf().get(id) ?? ''))];
    expect(families.length).toBeGreaterThan(1);
    const save = vi.spyOn(TestBed.inject(DocumentActions), 'saveFamilyDocument').mockResolvedValue();
    await model.output('word');
    expect(save).toHaveBeenCalledWith(families);
    expect(model.busy()).toBeNull();
  });
});

describe('a print layout shared with another couple in the studio', () => {
  it('brings the layout back when they are chosen, highlighting them, until they have their own again', () => {
    const store = TestBed.inject(TreeStore);
    const model = TestBed.inject(PrintModel);
    store.load(sampleDocument());
    model.chooseMiddle('I11');
    model.set({ partnerId: 'I15', paper: 'A1' });
    model.set({ moves: { I3: { x: 40, y: 0 } } });
    model.saveForMiddle(false);
    const family = store.doc().families.find((f) => f.partners.length === 2 && !f.partners.includes('I11') && f.children.length > 0)!;
    const [b1, b2] = family.partners;
    model.shareWith(family.id, false);
    expect(model.sharedCouples().map((c) => c.id)).toEqual([family.id]);
    expect(model.savedDiffers()).toBe(false);

    model.chooseMiddle(b1);
    const print = store.doc().print!;
    expect([print.centerId, print.partnerId, print.paper, print.moves, print.layoutOf]).toEqual([
      b1,
      b2,
      'A1',
      { I3: { x: 40, y: 0 } },
      { centerId: 'I11', partnerId: 'I15' },
    ]);
    expect(model.saved()).toBeDefined();
    expect(model.savedDiffers()).toBe(false);
    expect(model.layoutNames()).toHaveLength(2);
    // Swapping the two keeps the cards moved by hand: the layout is not theirs.
    model.set({ centerId: b2, partnerId: b1 });
    expect(store.doc().print?.moves).toEqual({ I3: { x: 40, y: 0 } });

    model.ownLayout();
    expect(store.doc().print?.layoutOf).toBeUndefined();
    expect(store.doc().print?.moves).toBeUndefined();
    expect(model.saved()).toBeUndefined();
    expect(store.doc().savedPrints?.[0].sharedWith).toBeUndefined();
  });
});
