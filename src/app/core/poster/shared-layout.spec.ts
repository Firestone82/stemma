import { sampleDocument } from '../model/sample';
import { savePrintFor, savedPrintForCouple, savedPrintOf, sharePrint, forgetPrintFor } from '../model/operations';
import { DEFAULT_PRINT, PrintSettings, TreeDocument } from '../model/types';
import { parseTree } from '../xml/parser';
import { serializeTree } from '../xml/serializer';
import { renderPoster } from './poster';

const measure = (t: string, font: string) => t.length * Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 12) * 0.5;
const render = (doc: TreeDocument, settings: Partial<PrintSettings>) =>
  renderPoster({ doc, settings: { ...DEFAULT_PRINT, ...settings }, measure, now: new Date('2026-01-01T00:00:00Z') });
const cards = (svg: string) =>
  new Map(
    [...svg.matchAll(/<g class="card" data-person="([^"]+)" transform="translate\(([-\d.]+),([-\d.]+)\)"/g)].map((m) => [m[1], [Number(m[2]), Number(m[3])]]),
  );

/** A couple on the print of the couple in the middle, other than them. */
function otherCouple(doc: TreeDocument, settings: Partial<PrintSettings>) {
  const p = render(doc, settings);
  const shown = new Set(p.shown);
  const family = doc.families.find(
    (f) => f.partners.length === 2 && f.partners.every((id) => shown.has(id)) && !f.partners.includes(p.centerId!) && f.children.length > 0,
  )!;
  return { p, family };
}

describe('a print layout shared with another couple', () => {
  const doc = sampleDocument();
  const a = { centerId: 'I11', partnerId: 'I15', paper: 'A2', moves: { I3: { x: 40, y: 0 } } };

  it('lays the page out as that couple has it, and only frames the couple it is for', () => {
    const { family } = otherCouple(doc, a);
    const [b1, b2] = family.partners;
    // Shared with them: the first couple's page keeps room round them as well.
    const d = sharePrint(savePrintFor(doc, { ...DEFAULT_PRINT, ...a }), { ...DEFAULT_PRINT, ...a }, family.id);
    const own = render(d, a);
    const shared = render(d, { ...a, centerId: b1, partnerId: b2, layoutOf: { centerId: 'I11', partnerId: 'I15' } });
    expect([shared.centerId, shared.partnerId]).toEqual([b1, b2]);
    expect(shared.anchorId).toBe('I11');
    expect(shared.around).toEqual({ centerId: 'I11', partnerId: 'I15' });
    // Every card where it is on the first couple's print (with the card moved by hand), only the frame elsewhere.
    expect(cards(shared.svg)).toEqual(cards(own.svg));
    expect(shared.svg).not.toEqual(own.svg);
    // Laid out around them, the page is a different one.
    const theirs = render(d, { ...a, centerId: b1, partnerId: b2 });
    expect(cards(theirs.svg)).not.toEqual(cards(own.svg));
  });

  it('is found for the couple it is shared with, saved into the first print, and stops when forgotten', () => {
    const { family } = otherCouple(doc, a);
    const [b1, b2] = family.partners;
    let d = savePrintFor(doc, { ...DEFAULT_PRINT, ...a });
    // Something kept for them on their own gives way to the shared layout.
    d = savePrintFor(d, { ...DEFAULT_PRINT, centerId: b1, partnerId: b2, paper: 'A4' });
    d = sharePrint(d, savedPrintForCouple(d, 'I11', 'I15')!, family.id);
    expect(d.savedPrints).toHaveLength(1);
    const theirs = savedPrintForCouple(d, b2, b1)!;
    expect([theirs.centerId, theirs.partnerId, theirs.paper, theirs.layoutOf, theirs.sharedWith]).toEqual([
      b2,
      b1,
      'A2',
      { centerId: 'I11', partnerId: 'I15' },
      undefined,
    ]);
    expect(savedPrintOf(d, b1)?.layoutOf?.centerId).toBe('I11');
    // Saved from their print: the first couple's print changes, still shared.
    d = savePrintFor(d, { ...theirs, paper: 'A1' });
    expect(d.savedPrints).toHaveLength(1);
    expect(savedPrintForCouple(d, 'I11', 'I15')).toMatchObject({ paper: 'A1', sharedWith: [family.id] });
    expect(savedPrintForCouple(d, 'I11', 'I15')?.layoutOf).toBeUndefined();
    // Saving the first couple's print keeps whom it is shared with.
    d = savePrintFor(d, { ...DEFAULT_PRINT, ...a, paper: 'A0' });
    expect(savedPrintForCouple(d, b1, b2)?.paper).toBe('A0');
    // In the file and back.
    const back = parseTree(serializeTree(d)).doc;
    expect(savedPrintForCouple(back, b1, b2)?.layoutOf).toEqual({ centerId: 'I11', partnerId: 'I15' });
    // Forgotten from their print: only the sharing goes.
    d = forgetPrintFor(d, savedPrintForCouple(d, b1, b2)!);
    expect(savedPrintForCouple(d, b1, b2)).toBeUndefined();
    expect(savedPrintForCouple(d, 'I11', 'I15')?.sharedWith).toBeUndefined();
  });

  it('keeps the layout of the print at hand in the file', () => {
    const d: TreeDocument = { ...doc, print: { ...DEFAULT_PRINT, centerId: 'I3', partnerId: 'I4', layoutOf: { centerId: 'I11', partnerId: null } } };
    expect(parseTree(serializeTree(d)).doc.print?.layoutOf).toEqual({ centerId: 'I11', partnerId: null });
  });
});
