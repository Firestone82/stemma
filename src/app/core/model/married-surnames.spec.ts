import { czechSurnameFor } from '../lang/cs-surnames';
import { DocBuilder } from '../testing/fixtures';
import { marriedSurnames, surnameFromHusband, withMarriedSurnames } from './married-surnames';
import { deleteFamily, removePartner, updatePerson } from './operations';
import { SAME_SURNAME } from './surnames';
import { TreeIndex } from './tree-index';
import { parseTree } from '../xml/parser';
import { serializeTree } from '../xml/serializer';

describe('surnames taken from husbands', () => {
  function tree() {
    const b = new DocBuilder();
    b.person('PM', 'Pavel', 'Mikula', 'male');
    b.person('JA', 'Jana', '', 'female'); // nothing recorded: Mikulová
    b.person('EV', 'Eva', 'Nováková', 'female'); // recorded, and just what her husband's gives
    b.person('KN', 'Karel', 'Novák', 'male');
    b.person('LN', 'Lenka', 'Dvořáková', 'female'); // her own, kept
    b.person('ZD', 'Zuzana', '', 'female'); // divorced: keeps Svobodová
    b.person('OS', 'Ota', 'Svoboda', 'male');
    b.person('BP', 'Bára', '', 'female'); // partners, not married
    b.person('TH', 'Tomáš', 'Horák', 'male');
    b.family('F1', ['PM', 'JA']);
    b.family('F2', ['KN', 'EV']);
    b.family('F3', ['KN', 'LN']);
    b.family('F4', ['OS', 'ZD'], [], { end: { reason: 'divorce' } });
    b.family('F5', ['TH', 'BP'], [], { kind: 'partnership' });
    return b.build();
  }

  it('gives a wife her husband’s surname in her form, when she has none', () => {
    const doc = tree();
    const index = new TreeIndex(doc);
    const jana = doc.people.find((p) => p.id === 'JA')!;
    expect(surnameFromHusband(index, jana, czechSurnameFor)).toBe('Mikulová');
    expect(surnameFromHusband(index, jana, SAME_SURNAME)).toBe('Mikula');
    expect(
      surnameFromHusband(
        index,
        doc.people.find((p) => p.id === 'ZD')!,
        czechSurnameFor,
      ),
    ).toBe('Svobodová');
    expect(
      surnameFromHusband(
        index,
        doc.people.find((p) => p.id === 'BP')!,
        czechSurnameFor,
      ),
    ).toBe('');
    expect(
      surnameFromHusband(
        index,
        doc.people.find((p) => p.id === 'PM')!,
        czechSurnameFor,
      ),
    ).toBe('');
    // A transgender partner takes no surname from a husband: it is theirs to write.
    expect(surnameFromHusband(index, { ...jana, sex: 'transgender' }, czechSurnameFor)).toBe('');
  });

  it('fills the surnames in, marks them as taken, and leaves them out of the file', () => {
    const doc = withMarriedSurnames(tree(), czechSurnameFor);
    const name = (id: string) => doc.people.find((p) => p.id === id)!.name;
    expect(name('JA')).toEqual({ given: 'Jana', surname: 'Mikulová', derived: true });
    expect(name('EV')).toEqual({ given: 'Eva', surname: 'Nováková' });
    expect(name('LN').surname).toBe('Dvořáková');
    expect(name('ZD')).toEqual({ given: 'Zuzana', surname: 'Svobodová', derived: true });
    expect(name('BP').surname).toBe('');
    expect(withMarriedSurnames(doc, czechSurnameFor)).toBe(doc);
    const xml = serializeTree(doc);
    expect(xml).toContain('<name given="Jana"/>');
    expect(xml).toContain('<name given="Eva" surname="Nováková"/>');
  });

  it('takes a recorded surname that is just the husband’s as filled in, when a file is opened', () => {
    const doc = withMarriedSurnames(tree(), czechSurnameFor, true);
    expect(doc.people.find((p) => p.id === 'EV')!.name).toEqual({ given: 'Eva', surname: 'Nováková', derived: true });
    expect(doc.people.find((p) => p.id === 'LN')!.name.derived).toBeUndefined();
  });

  it('follows the husband’s surname and the marriage, and gives way to a surname typed in', () => {
    let doc = withMarriedSurnames(tree(), czechSurnameFor);
    doc = withMarriedSurnames(updatePerson(doc, 'PM', { name: { surname: 'Mikulka' } }), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'JA')!.name.surname).toBe('Mikulková');
    doc = withMarriedSurnames(updatePerson(doc, 'JA', { name: { surname: 'Malá' } }), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'JA')!.name).toEqual({ given: 'Jana', surname: 'Malá' });
    doc = withMarriedSurnames(updatePerson(doc, 'JA', { name: { surname: '' } }), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'JA')!.name).toEqual({ given: 'Jana', surname: 'Mikulková', derived: true });
    // Divorced, she keeps his surname; an annulled marriage gives her none.
    const ending = (reason: 'divorce' | 'annulment') => ({ ...doc, families: doc.families.map((f) => (f.id === 'F1' ? { ...f, end: { reason } } : f)) });
    expect(withMarriedSurnames(ending('divorce'), czechSurnameFor).people.find((p) => p.id === 'JA')!.name).toEqual({
      given: 'Jana',
      surname: 'Mikulková',
      derived: true,
    });
    expect(withMarriedSurnames(ending('annulment'), czechSurnameFor).people.find((p) => p.id === 'JA')!.name).toEqual({ given: 'Jana', surname: '' });
  });

  it('keeps a divorced woman’s surname of her own when one is typed in', () => {
    let doc = withMarriedSurnames(tree(), czechSurnameFor);
    doc = withMarriedSurnames(updatePerson(doc, 'ZD', { name: { surname: 'Malá' } }), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'ZD')!.name).toEqual({ given: 'Zuzana', surname: 'Malá' });
  });

  it('takes the surname a husband has from his father when his own is not typed in', () => {
    const b = new DocBuilder();
    b.person('GF', 'Josef', 'Mikula', 'male');
    b.person('H', 'Pavel', '', 'male');
    b.person('W', 'Jana', '', 'female');
    b.family('P', ['GF'], ['H']);
    b.family('M', ['H', 'W']);
    let doc = withMarriedSurnames(b.build(), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'W')!.name).toEqual({ given: 'Jana', surname: 'Mikulová', derived: true });
    // And follows it when his father's changes.
    doc = withMarriedSurnames(updatePerson(doc, 'GF', { name: { surname: 'Novák' } }), czechSurnameFor);
    expect(doc.people.find((p) => p.id === 'W')!.name.surname).toBe('Nováková');
  });
});

describe('the surname of a woman married more than once', () => {
  function tree() {
    const b = new DocBuilder();
    b.person('W', 'Marie', '', 'female');
    b.person('H1', 'Karel', 'Novák', 'male');
    b.person('H2', 'Pavel', 'Mikula', 'male');
    b.person('H3', 'Jan', 'Novák', 'male'); // another Novák: his surname is listed once
    b.person('H4', 'Tomáš', 'Horák', 'male');
    b.family('F1', ['H1', 'W'], [], { start: { date: { value: '1950' } }, end: { reason: 'death' } });
    b.family('F2', ['W', 'H2'], [], { start: { date: { value: '1960' } }, end: { reason: 'divorce' } });
    b.family('F3', ['H3', 'W'], [], { start: { date: { value: '1970' } } });
    b.family('F4', ['H4', 'W'], [], { kind: 'partnership', start: { date: { value: '1980' } } });
    return b.build();
  }
  const name = (doc: ReturnType<typeof tree>) => doc.people.find((p) => p.id === 'W')!.name;
  const choose = (doc: ReturnType<typeof tree>, familyId: string) =>
    withMarriedSurnames(updatePerson(doc, 'W', { name: { surname: '', surnameFrom: familyId } }), czechSurnameFor);

  it('lists the surname of each husband in her form, first marriage first, however the marriage ended', () => {
    const index = new TreeIndex(tree());
    const list = (id: string, form = czechSurnameFor) =>
      marriedSurnames(index, index.person(id)!, form).map((m) => `${m.familyId}:${m.husband.id}:${m.surname}`);
    expect(list('W')).toEqual(['F1:H1:Nováková', 'F2:H2:Mikulová']);
    expect(list('W', SAME_SURNAME)).toEqual(['F1:H1:Novák', 'F2:H2:Mikula']);
    expect(list('H2')).toEqual([]);
  });

  it('takes it from the marriage chosen, follows that husband, and gives way to one written in', () => {
    let doc = withMarriedSurnames(tree(), czechSurnameFor);
    // Unless chosen, her current husband's.
    expect(name(doc)).toEqual({ given: 'Marie', surname: 'Nováková', derived: true });
    doc = choose(doc, 'F2');
    expect(name(doc)).toEqual({ given: 'Marie', surname: 'Mikulová', derived: true, surnameFrom: 'F2' });
    doc = withMarriedSurnames(updatePerson(doc, 'H2', { name: { surname: 'Mikulka' } }), czechSurnameFor);
    expect(name(doc).surname).toBe('Mikulková');
    // While he has no surname to give, she has her current husband's, and his again once it is back.
    doc = withMarriedSurnames(updatePerson(doc, 'H2', { name: { surname: '' } }), czechSurnameFor);
    expect(name(doc)).toEqual({ given: 'Marie', surname: 'Nováková', derived: true, surnameFrom: 'F2' });
    doc = withMarriedSurnames(updatePerson(doc, 'H2', { name: { surname: 'Mikula' } }), czechSurnameFor);
    expect(name(doc).surname).toBe('Mikulová');
    // Written in by hand: her own, and the choice is gone with it.
    doc = withMarriedSurnames(updatePerson(doc, 'W', { name: { surname: 'Dvořáková' } }), czechSurnameFor);
    expect(name(doc)).toEqual({ given: 'Marie', surname: 'Dvořáková' });
    doc = withMarriedSurnames(updatePerson(doc, 'W', { name: { surname: '' } }), czechSurnameFor);
    expect(name(doc)).toEqual({ given: 'Marie', surname: 'Nováková', derived: true });
  });

  it('keeps the marriage chosen in the file instead of the surname, and forgets it once she is not in it', () => {
    const doc = choose(withMarriedSurnames(tree(), czechSurnameFor), 'F2');
    const xml = serializeTree(doc);
    expect(xml).toContain('<name given="Marie" surnameFrom="F2"/>');
    expect(name(withMarriedSurnames(parseTree(xml).doc, czechSurnameFor, true))).toEqual({
      given: 'Marie',
      surname: 'Mikulová',
      derived: true,
      surnameFrom: 'F2',
    });
    // Not written for a surname of her own.
    expect(serializeTree(withMarriedSurnames(updatePerson(doc, 'W', { name: { surname: 'Malá' } }), czechSurnameFor))).toContain(
      '<name given="Marie" surname="Malá"/>',
    );
    expect(name(withMarriedSurnames(deleteFamily(doc, 'F2'), czechSurnameFor))).toEqual({ given: 'Marie', surname: 'Nováková', derived: true });
    expect(name(withMarriedSurnames(removePartner(doc, 'F2', 'W'), czechSurnameFor)).surnameFrom).toBeUndefined();
  });
});
