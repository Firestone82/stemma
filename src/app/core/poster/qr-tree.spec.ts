import { sampleDocument } from '../model/sample';
import { DEFAULT_PRINT } from '../model/types';
import { serializeTree } from '../xml/serializer';
import { parseTree } from '../xml/parser';
import { packTree, printTree, unpackTree } from './qr-tree';

describe("a print's tree in its QR code", () => {
  it('keeps only the people on the page and the families between them', () => {
    const doc = sampleDocument();
    const shown = doc.people.slice(0, 6).map((p) => p.id);
    const tree = printTree(doc, shown, { ...DEFAULT_PRINT, title: 'Test' });
    expect(tree.people.map((p) => p.id)).toEqual(shown);
    for (const f of tree.families) {
      for (const id of [...f.partners, ...f.children.map((c) => c.personId)]) expect(shown).toContain(id);
    }
    expect(tree.print?.title).toBe('Test');
    expect(tree.savedPrints).toBeUndefined();
  });

  it('packs into URL-safe text and back', async () => {
    const xml = serializeTree(
      printTree(
        sampleDocument(),
        sampleDocument().people.map((p) => p.id),
        DEFAULT_PRINT,
      ),
    );
    const packed = await packTree(xml);
    expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(packed.length).toBeLessThan(xml.length / 2);
    const back = await unpackTree(packed);
    expect(back).toBe(xml);
    expect(parseTree(back).doc.people.length).toBe(sampleDocument().people.length);
  });

  it('turns down text that is not a packed tree', async () => {
    await expect(unpackTree('not-a-tree')).rejects.toBeTruthy();
  });
});
