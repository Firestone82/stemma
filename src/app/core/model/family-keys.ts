/**
 * The families of a tree for printing: everyone born with one name (Novák and Nováková together, see surnameKey),
 * with the name as it is mostly written and how many were born into it.
 */
import { preferredSpelling } from '../colors/tinctures';
import { masculineSurname } from '../lang/cs-surnames';
import { surnameKey, unitingOf } from './names';
import { SAME_SURNAME, birthSurname } from './surnames';
import { TreeIndex } from './tree-index';
import { TreeDocument } from './types';

/** The family each person was born into, as a surnameKey (empty for people with no surname). */
export function familyKeyMap(doc: TreeDocument, index: TreeIndex): ReadonlyMap<string, string> {
  const united = unitingOf(doc.view);
  // The key folds the feminine forms, so no language's way of writing a daughter's name is needed here.
  return new Map(doc.people.map((p) => [p.id, surnameKey(birthSurname(index, p, SAME_SURNAME) || p.name.surname, united)]));
}

export interface FamilyChoice {
  key: string;
  /** The family's masculine name; empty for people with no surname. */
  label: string;
  count: number;
}

/** Every family in the tree, the biggest first. */
export function familyChoices(doc: TreeDocument, index: TreeIndex): FamilyChoice[] {
  const keys = familyKeyMap(doc, index);
  const groups = new Map<string, { spellings: Map<string, number>; men: Map<string, number>; count: number }>();
  for (const p of doc.people) {
    const key = keys.get(p.id) ?? '';
    const raw = (birthSurname(index, p, SAME_SURNAME) || p.name.surname).trim();
    const g = groups.get(key) ?? { spellings: new Map<string, number>(), men: new Map<string, number>(), count: 0 };
    if (raw) g.spellings.set(raw, (g.spellings.get(raw) ?? 0) + 1);
    if (raw && p.sex === 'male') g.men.set(raw, (g.men.get(raw) ?? 0) + 1);
    g.count++;
    groups.set(key, g);
  }
  return [...groups]
    .map(([key, g]) => ({ key, label: key ? (g.men.size ? preferredSpelling(g.men) : masculineSurname(preferredSpelling(g.spellings))) : '', count: g.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
