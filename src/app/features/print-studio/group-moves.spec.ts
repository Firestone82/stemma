import { sampleDocument } from '../../core/model/sample';
import { TreeIndex } from '../../core/model/tree-index';
import { leaders } from './group-moves';

describe('leaders', () => {
  const doc = sampleDocument();
  const index = new TreeIndex(doc);
  const shown = new Set(doc.people.map((p) => p.id));

  it('moves a child that is moved with its parent only with that parent', () => {
    // Tomáš and his son Leo.
    expect(leaders(index, shown, ['I29', 'I22'])).toEqual(['I22']);
  });

  it('moves a partner who married in with the one they stand beside', () => {
    // Mia married in beside Tomáš.
    expect(leaders(index, shown, ['I26', 'I22'])).toEqual(['I22']);
  });

  it('moves a grandchild with a grandparent, and a child with the mother who married in', () => {
    // Simon, Tomáš's father, and Leo.
    expect(leaders(index, shown, ['I29', 'I11'])).toEqual(['I11']);
    expect(leaders(index, shown, ['I29', 'I26'])).toEqual(['I26']);
  });

  it('follows the page: someone whose parents are not on it goes on their own', () => {
    const without = new Set([...shown].filter((id) => id !== 'I22' && id !== 'I26'));
    expect(leaders(index, without, ['I29', 'I11'])).toEqual(['I29', 'I11']);
  });

  it('moves the children under a question-mark card with it, and the card itself', () => {
    // I3 hangs under the question mark of F2 (parents nobody has entered).
    expect(leaders(index, shown, ['I3', '?F2'])).toEqual(['?F2']);
    expect(leaders(index, shown, ['?F2', 'I3'])).toEqual(['?F2']);
  });
});
