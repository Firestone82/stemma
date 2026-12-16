/**
 * Pure editing operations. Each takes a document and returns a new one; the input
 * is never mutated, which is what makes undo/redo a matter of keeping snapshots.
 * Operations throw TreeOperationError with a code to translate and an English message.
 */
import { eventSortKey } from './dates';
import { newId } from './ids';
import { Notice, NoticeParams } from './notice';
import { displayName } from './names';
import { RelationshipStatus, statusChange } from './relationship';
import { TreeIndex } from './tree-index';
import {
  ChildRelation,
  Family,
  FamilyChild,
  FamilyKind,
  DEFAULT_PRINT,
  effectivePrint,
  LifeEvent,
  Person,
  PersonName,
  LayoutCouple,
  PrintSettings,
  Sex,
  TreeDocument,
  TreeMeta,
  ViewSettings,
} from './types';

/** Why an edit was refused. `code` and `params` are for translation; `message` is the English text. */
export class TreeOperationError extends Error implements Notice {
  readonly text: string;

  constructor(
    readonly code: OperationErrorCode,
    message: string,
    readonly params: NoticeParams = {},
  ) {
    super(message);
    this.text = message;
    this.name = 'TreeOperationError';
  }
}

export type OperationErrorCode =
  | 'own-parent'
  | 'descendant-as-parent'
  | 'already-parent'
  | 'two-parents'
  | 'own-partner'
  | 'already-partners'
  | 'kin-as-partner'
  | 'partner-related-to-children'
  | 'own-child'
  | 'ancestor-as-child'
  | 'has-parents'
  | 'already-child'
  | 'own-sibling'
  | 'kin-as-sibling'
  | 'already-sibling'
  | 'sibling-has-parents'
  | 'person-missing'
  | 'family-missing';

export interface PersonDraft {
  given?: string;
  /** Nobody knows the given name (see PersonName.givenUnknown). */
  givenUnknown?: boolean;
  surname?: string;
  birthSurname?: string;
  nickname?: string;
  sex?: Sex;
  birth?: LifeEvent;
  death?: LifeEvent;
  occupation?: string;
  notes?: string;
}

/** Either a person already in the tree or the details of a new one. */
export type PersonSource = { existingId: string } | { draft: PersonDraft };

export interface OpResult {
  doc: TreeDocument;
  /** The person that was created or linked. */
  personId: string;
  /** The family that received the link. */
  familyId: string;
}

export type PersonPatch = Partial<Omit<Person, 'id' | 'name'>> & { name?: Partial<PersonName> };
export type FamilyPatch = Partial<Pick<Family, 'kind' | 'engagement' | 'start' | 'end' | 'notes' | 'checked'>>;

// ---------------------------------------------------------------------------
// people

export function draftToPerson(id: string, draft: PersonDraft): Person {
  const person: Person = {
    id,
    sex: draft.sex ?? 'unknown',
    name: {
      given: (draft.given ?? '').trim(),
      surname: (draft.surname ?? '').trim(),
    },
  };
  if (draft.givenUnknown && !person.name.given) person.name.givenUnknown = true;
  const birthSurname = draft.birthSurname?.trim();
  if (birthSurname) person.name.birthSurname = birthSurname;
  const nickname = draft.nickname?.trim();
  if (nickname) person.name.nickname = nickname;
  if (draft.birth && (draft.birth.date || draft.birth.place || draft.birth.dateUnknown)) person.birth = { ...draft.birth };
  if (draft.death) person.death = { ...draft.death };
  if (draft.occupation?.trim()) person.occupation = draft.occupation.trim();
  if (draft.notes?.trim()) person.notes = draft.notes;
  return person;
}

export function addPerson(doc: TreeDocument, draft: PersonDraft): { doc: TreeDocument; personId: string } {
  const id = newId('I', takenIds(doc));
  return { doc: { ...doc, people: [...doc.people, draftToPerson(id, draft)] }, personId: id };
}

export function updatePerson(doc: TreeDocument, id: string, patch: PersonPatch): TreeDocument {
  requirePerson(doc, id);
  return {
    ...doc,
    people: doc.people.map((p) => {
      if (p.id !== id) return p;
      const next: Person = { ...p, ...patch, id: p.id, name: { ...p.name, ...(patch.name ?? {}) } };
      for (const key of Object.keys(patch) as (keyof PersonPatch)[]) {
        if (patch[key] === undefined) delete (next as unknown as Record<string, unknown>)[key];
      }
      if (patch.name) {
        // A surname typed in is the person's own, not one taken from the husband's, nor from a chosen marriage.
        if ('surname' in patch.name && !('derived' in patch.name)) delete next.name.derived;
        if ('surname' in patch.name && !('surnameFrom' in patch.name)) delete next.name.surnameFrom;
        // A given name typed in is no longer unknown.
        if (next.name.given?.trim()) delete next.name.givenUnknown;
        for (const key of Object.keys(patch.name) as (keyof PersonName)[]) {
          if (patch.name[key] === undefined) delete next.name[key];
        }
        next.name.given ??= '';
        next.name.surname ??= '';
      }
      return next;
    }),
  };
}

/** Removes a person and every link to them. Families left meaningless are removed too. */
export function deletePerson(doc: TreeDocument, id: string): TreeDocument {
  requirePerson(doc, id);
  return deletePeople(doc, new Set([id]));
}

export function deletePeople(doc: TreeDocument, ids: ReadonlySet<string>): TreeDocument {
  if (!ids.size) return doc;
  const affected: string[] = [];
  const families = doc.families.map((f) => {
    if (!f.partners.some((p) => ids.has(p)) && !f.children.some((c) => ids.has(c.personId))) return f;
    affected.push(f.id);
    return {
      ...f,
      partners: f.partners.filter((p) => !ids.has(p)),
      children: f.children.filter((c) => !ids.has(c.personId)),
    };
  });
  const meta = doc.meta.homePersonId && ids.has(doc.meta.homePersonId) ? withoutKey(doc.meta, 'homePersonId') : doc.meta;
  let print = doc.print;
  if (print?.centerId && ids.has(print.centerId)) print = withoutKey(withoutKey(print, 'centerId'), 'partnerId');
  if (print?.partnerId && ids.has(print.partnerId)) print = withoutKey(print, 'partnerId');
  const next: TreeDocument = { ...doc, meta, people: doc.people.filter((p) => !ids.has(p.id)), families };
  if (print) next.print = print;
  return cleanupFamilies(next, affected);
}

// ---------------------------------------------------------------------------
// relationships

/**
 * Adds a parent to `childId`.
 * - If the child's parents have a free slot, the new parent fills it, which also
 *   makes them the parent of the child's full siblings. Pass `onlyThisChild` to
 *   give the child a family of its own with the known parent instead.
 * - Adoptive, foster and step parents get a separate family.
 */
export function addParent(
  doc: TreeDocument,
  childId: string,
  source: PersonSource,
  relation: ChildRelation = 'biological',
  options: { onlyThisChild?: boolean } = {},
): OpResult {
  requirePerson(doc, childId);
  const index = new TreeIndex(doc);
  const { doc: withParent, personId: parentId } = resolveSource(doc, source);
  const child = index.person(childId)!;

  if (parentId === childId) throw new TreeOperationError('own-parent', 'A person cannot be their own parent.');
  if ('existingId' in source) {
    const names = { parent: displayName(index.person(parentId)), child: displayName(child) };
    if (index.descendants(childId).has(parentId)) {
      throw new TreeOperationError('descendant-as-parent', `${names.parent} is a descendant of ${names.child}, so they cannot also be a parent.`, names);
    }
    if (index.allParents(childId).some((p) => p.id === parentId)) {
      throw new TreeOperationError('already-parent', `${names.parent} is already a parent of ${names.child}.`, names);
    }
  }

  const current = index.primaryParentFamily(childId);
  const currentRelation = current ? index.childRelation(current, childId) : undefined;
  const sameKind = current && relationGroup(currentRelation!) === relationGroup(relation);

  if (current && sameKind && current.partners.length < 2) {
    const siblings = current.children.filter((c) => c.personId !== childId);
    if (options.onlyThisChild && siblings.length > 0 && current.partners.length === 1) {
      // Split the child out into a family with the known parent and the new one.
      const known = current.partners[0];
      let next = removeChildFrom(withParent, current.id, childId);
      const existing = new TreeIndex(next).familyBetween(known, parentId);
      if (existing) {
        next = insertChild(next, existing.id, { personId: childId, relation: currentRelation ?? relation });
        return { doc: next, personId: parentId, familyId: existing.id };
      }
      const famId = newId('F', takenIds(next));
      const fam: Family = {
        id: famId,
        kind: 'marriage',
        partners: [known, parentId],
        children: [{ personId: childId, relation: currentRelation ?? relation }],
      };
      return { doc: cleanupFamilies({ ...next, families: [...next.families, fam] }, [current.id]), personId: parentId, familyId: famId };
    }
    // The new parent and the known one are a couple already: the children go under that marriage
    // instead of the two of them becoming a couple a second time.
    const couple = current.partners.length === 1 ? new TreeIndex(withParent).familyBetween(current.partners[0], parentId) : undefined;
    if (couple && couple.id !== current.id) {
      let next = withParent;
      for (const c of current.children) next = insertChild(removeChildFrom(next, current.id, c.personId), couple.id, withoutKey(c, 'birthGroup'));
      return { doc: cleanupFamilies(next, [current.id]), personId: parentId, familyId: couple.id };
    }
    const updated: Family = { ...current, partners: [...current.partners, parentId] };
    if (current.partners.length === 0 && current.kind === 'unknown') updated.kind = 'marriage';
    return { doc: replaceFamily(withParent, updated), personId: parentId, familyId: current.id };
  }

  if (current && sameKind && relation === 'biological') {
    throw new TreeOperationError('two-parents', `${displayName(child)} already has two parents.`, { child: displayName(child) });
  }

  // A separate family for adoptive, foster or step parents, or the first parent.
  const famId = newId('F', takenIds(withParent));
  const family: Family = {
    id: famId,
    kind: 'marriage',
    partners: [parentId],
    children: [{ personId: childId, relation }],
  };
  return { doc: { ...withParent, families: [...withParent.families, family] }, personId: parentId, familyId: famId };
}

export interface AddPartnerOptions {
  kind?: FamilyKind;
  /** The couple's status, such as divorced or widowed; it decides the kind of family. */
  status?: RelationshipStatus;
  /** A family where `personId` is the only parent; the partner becomes its other parent. */
  joinFamilyId?: string;
}

export function addPartner(doc: TreeDocument, personId: string, source: PersonSource, options: AddPartnerOptions = {}): OpResult {
  requirePerson(doc, personId);
  const index = new TreeIndex(doc);
  const { doc: withPartner, personId: partnerId } = resolveSource(doc, source);
  if (partnerId === personId) throw new TreeOperationError('own-partner', 'A person cannot be their own partner.');
  if ('existingId' in source) {
    if (index.familyBetween(personId, partnerId)) {
      const names = { a: displayName(index.person(personId)), b: displayName(index.person(partnerId)) };
      throw new TreeOperationError('already-partners', `${names.a} and ${names.b} are already partners.`, names);
    }
    if (index.ancestors(personId).has(partnerId) || index.descendants(personId).has(partnerId)) {
      throw new TreeOperationError('kin-as-partner', 'A parent or ancestor cannot also be a partner. Check the relationship you picked.');
    }
  }

  if (options.joinFamilyId) {
    const fam = withPartner.families.find((f) => f.id === options.joinFamilyId);
    if (fam && fam.partners.length === 1 && fam.partners[0] === personId) {
      const updated: Family = { ...fam, partners: [personId, partnerId] };
      if (options.kind) updated.kind = options.kind;
      if ('existingId' in source && fam.children.some((c) => c.personId === partnerId || new TreeIndex(withPartner).ancestors(c.personId).has(partnerId))) {
        throw new TreeOperationError('partner-related-to-children', 'That person is already related to these children as a child or descendant.');
      }
      return withStatus({ doc: replaceFamily(withPartner, updated), personId: partnerId, familyId: fam.id }, options.status);
    }
  }

  const famId = newId('F', takenIds(withPartner));
  const family: Family = { id: famId, kind: options.kind ?? 'marriage', partners: [personId, partnerId], children: [] };
  return withStatus({ doc: { ...withPartner, families: [...withPartner.families, family] }, personId: partnerId, familyId: famId }, options.status);
}

/** Applies a relationship status to the family an add operation made or joined. */
function withStatus(result: OpResult, status: RelationshipStatus | undefined): OpResult {
  return status ? { ...result, doc: setRelationshipStatus(result.doc, result.familyId, status) } : result;
}

export interface AddChildOptions {
  /** The child's other parent. `null` means unknown or none. */
  otherParentId: string | null;
  relation?: ChildRelation;
}

export function addChild(doc: TreeDocument, personId: string, source: PersonSource, options: AddChildOptions): OpResult {
  requirePerson(doc, personId);
  const relation = options.relation ?? 'biological';
  const index = new TreeIndex(doc);
  const { doc: withChild, personId: childId } = resolveSource(doc, source);
  const parentIds = options.otherParentId ? [personId, options.otherParentId] : [personId];

  if (parentIds.includes(childId)) throw new TreeOperationError('own-child', 'A person cannot be their own child.');
  if ('existingId' in source) {
    const ancestors = index.ancestors(personId);
    if (options.otherParentId) for (const a of index.ancestors(options.otherParentId)) ancestors.add(a);
    const child = displayName(index.person(childId));
    if (ancestors.has(childId)) {
      throw new TreeOperationError('ancestor-as-child', `${child} is an ancestor here, so they cannot also be a child.`, { child });
    }
    const primary = index.primaryParentFamily(childId);
    if (primary && relationGroup(relation) === relationGroup(index.childRelation(primary, childId))) {
      throw new TreeOperationError('has-parents', `${child} already has parents. Add the link from those parents instead, or choose an adoptive relation.`, {
        child,
      });
    }
  }

  const freshIndex = new TreeIndex(withChild);
  let family = options.otherParentId ? freshIndex.familyBetween(personId, options.otherParentId) : freshIndex.singleParentFamily(personId);

  if (family?.children.some((c) => c.personId === childId)) {
    throw new TreeOperationError('already-child', 'This child is already listed in that family.');
  }

  if (!family) {
    if (options.otherParentId) requirePerson(withChild, options.otherParentId);
    const famId = newId('F', takenIds(withChild));
    family = { id: famId, kind: 'marriage', partners: parentIds, children: [] };
    const next = { ...withChild, families: [...withChild.families, family] };
    return { doc: insertChild(next, famId, { personId: childId, relation }), personId: childId, familyId: famId };
  }
  return { doc: insertChild(withChild, family.id, { personId: childId, relation }), personId: childId, familyId: family.id };
}

/**
 * Adds a full sibling. When the person has no recorded parents, the two are
 * grouped in a family with unknown parents, which can be filled in later.
 */
/** Adds a sibling to the person's parents' family; `relation` is theirs to that family, by default the same as the person's. */
export function addSibling(doc: TreeDocument, personId: string, source: PersonSource, relation?: ChildRelation): OpResult {
  requirePerson(doc, personId);
  const index = new TreeIndex(doc);
  const { doc: withSibling, personId: siblingId } = resolveSource(doc, source);
  if (siblingId === personId) throw new TreeOperationError('own-sibling', 'A person cannot be their own sibling.');
  const family = index.primaryParentFamily(personId);

  if ('existingId' in source) {
    const sibling = displayName(index.person(siblingId));
    if (index.ancestors(personId).has(siblingId) || index.descendants(personId).has(siblingId)) {
      throw new TreeOperationError('kin-as-sibling', 'An ancestor or descendant cannot also be a sibling.');
    }
    if (family?.children.some((c) => c.personId === siblingId)) {
      throw new TreeOperationError('already-sibling', `${sibling} is already a sibling.`, { sibling });
    }
    if (index.parentFamilies(siblingId).length > 0) {
      throw new TreeOperationError('sibling-has-parents', `${sibling} already has parents. Link the two families through the parents instead.`, { sibling });
    }
  }

  if (family) {
    const rel = relation ?? index.childRelation(family, personId);
    return { doc: insertChild(withSibling, family.id, { personId: siblingId, relation: rel }), personId: siblingId, familyId: family.id };
  }
  const famId = newId('F', takenIds(withSibling));
  const fam: Family = {
    id: famId,
    kind: 'unknown',
    partners: [],
    children: [{ personId, relation: 'biological' }],
  };
  const next = { ...withSibling, families: [...withSibling.families, fam] };
  return { doc: insertChild(next, famId, { personId: siblingId, relation: relation ?? 'biological' }), personId: siblingId, familyId: famId };
}

// ---------------------------------------------------------------------------
// families

export function updateFamily(doc: TreeDocument, familyId: string, patch: FamilyPatch): TreeDocument {
  const fam = requireFamily(doc, familyId);
  const next: Family = { ...fam, ...patch };
  for (const key of Object.keys(patch) as (keyof FamilyPatch)[]) {
    if (patch[key] === undefined) delete next[key];
  }
  return replaceFamily(doc, next);
}

/** Sets married, engaged, divorced and so on, keeping dates and places that still apply. */
export function setRelationshipStatus(doc: TreeDocument, familyId: string, status: RelationshipStatus): TreeDocument {
  const fam = requireFamily(doc, familyId);
  const change = statusChange(fam, status);
  return updateFamily(doc, familyId, { kind: change.kind, engagement: change.engagement, end: change.end });
}

export function setChildRelation(doc: TreeDocument, familyId: string, childId: string, relation: ChildRelation): TreeDocument {
  const fam = requireFamily(doc, familyId);
  return replaceFamily(doc, {
    ...fam,
    children: fam.children.map((c) => (c.personId === childId ? { ...c, relation } : c)),
  });
}

/** Detaches a child from a family (the people stay in the tree). */
/**
 * Moves a child to another family of one of their parents: from a one-parent
 * family under that parent's marriage, or from one marriage to another. How the
 * child belongs (birth, adopted…) goes with them; the family left with nobody
 * to hold together is removed.
 */
export function moveChildToFamily(doc: TreeDocument, fromFamilyId: string, toFamilyId: string, childId: string): TreeDocument {
  const from = requireFamily(doc, fromFamilyId);
  const to = requireFamily(doc, toFamilyId);
  const entry = from.children.find((c) => c.personId === childId);
  if (!entry || from.id === to.id) return doc;
  const index = new TreeIndex(doc);
  const child = index.person(childId);
  for (const p of to.partners) {
    if (p === childId || index.descendants(childId).has(p)) {
      const names = { parent: displayName(index.person(p)), child: displayName(child) };
      throw new TreeOperationError('descendant-as-parent', `${names.parent} is a descendant of ${names.child}, so they cannot also be a parent.`, names);
    }
  }
  let next = removeChildFrom(doc, from.id, childId);
  // Twins are twins in the family they were born into; in another one the child stands alone.
  if (!to.children.some((c) => c.personId === childId)) next = insertChild(next, to.id, withoutKey(entry, 'birthGroup'));
  return cleanupFamilies(next, [from.id]);
}

export function removeChild(doc: TreeDocument, familyId: string, childId: string): TreeDocument {
  requireFamily(doc, familyId);
  return cleanupFamilies(removeChildFrom(doc, familyId, childId), [familyId]);
}

/** Removes a partner from a family; the children stay with the other partner. */
export function removePartner(doc: TreeDocument, familyId: string, personId: string): TreeDocument {
  const fam = requireFamily(doc, familyId);
  return cleanupFamilies(replaceFamily(doc, { ...fam, partners: fam.partners.filter((p) => p !== personId) }), [familyId]);
}

export function deleteFamily(doc: TreeDocument, familyId: string): TreeDocument {
  requireFamily(doc, familyId);
  return { ...doc, families: doc.families.filter((f) => f.id !== familyId) };
}

export function moveChild(doc: TreeDocument, familyId: string, childId: string, delta: number): TreeDocument {
  const fam = requireFamily(doc, familyId);
  const from = fam.children.findIndex((c) => c.personId === childId);
  if (from < 0) return doc;
  const to = Math.max(0, Math.min(fam.children.length - 1, from + delta));
  if (to === from) return doc;
  const children = [...fam.children];
  const [item] = children.splice(from, 1);
  children.splice(to, 0, item);
  return replaceFamily(doc, { ...fam, children });
}

/** Reorders a family's children by birth date; undated children keep their place. */
export function sortChildrenByBirth(doc: TreeDocument, familyId: string): TreeDocument {
  const fam = requireFamily(doc, familyId);
  const people = new Map(doc.people.map((p) => [p.id, p]));
  const dated = fam.children
    .map((c, i) => ({ c, i, key: eventSortKey(people.get(c.personId)?.birth) }))
    .filter((x) => x.key !== undefined)
    .sort((a, b) => a.key! - b.key! || a.i - b.i);
  const slots = fam.children.map((c, i) => (eventSortKey(people.get(c.personId)?.birth) !== undefined ? i : -1)).filter((i) => i >= 0);
  const children = [...fam.children];
  slots.forEach((slot, n) => (children[slot] = dated[n].c));
  return replaceFamily(doc, { ...fam, children });
}

// ---------------------------------------------------------------------------
// document

export function updateMeta(doc: TreeDocument, patch: Partial<TreeMeta>): TreeDocument {
  const meta: TreeMeta = { ...doc.meta, ...patch };
  for (const key of Object.keys(patch) as (keyof TreeMeta)[]) {
    if (patch[key] === undefined) delete meta[key];
  }
  return { ...doc, meta };
}

export function updateView(doc: TreeDocument, patch: Partial<ViewSettings>): TreeDocument {
  return { ...doc, view: { ...doc.view, ...patch } };
}

/** How many dates of birth and of death in the tree are ticked as unknown (LifeEvent.dateUnknown). */
export function unknownDateCount(doc: TreeDocument): number {
  return doc.people.reduce((n, p) => n + Number(!!p.birth?.dateUnknown) + Number(!!p.death?.dateUnknown), 0);
}

/**
 * Unticks every date of birth and of death marked as unknown, so that the checks ask about each of them again.
 * Nothing else changes: someone who died is still someone who died.
 */
/** Marks a family's data as confirmed in the review (on `day`, YYYY-MM-DD), or takes the mark off. */
export function setFamilyChecked(doc: TreeDocument, familyId: string, day: string | undefined): TreeDocument {
  return updateFamily(doc, familyId, { checked: day });
}

/** Takes the confirmation off every family, to go through them all again. */
export function clearFamilyChecks(doc: TreeDocument): TreeDocument {
  if (!doc.families.some((f) => f.checked)) return doc;
  return {
    ...doc,
    families: doc.families.map((f) => {
      if (!f.checked) return f;
      const rest = { ...f };
      delete rest.checked;
      return rest;
    }),
  };
}

export function clearUnknownDates(doc: TreeDocument): TreeDocument {
  if (!unknownDateCount(doc)) return doc;
  const without = (event: LifeEvent | undefined, keep: boolean): LifeEvent | undefined => {
    if (!event?.dateUnknown) return event;
    const rest = { ...event };
    delete rest.dateUnknown;
    return keep || Object.keys(rest).length ? rest : undefined;
  };
  return {
    ...doc,
    people: doc.people.map((p) => {
      if (!p.birth?.dateUnknown && !p.death?.dateUnknown) return p;
      const next: Person = { ...p, birth: without(p.birth, false), death: without(p.death, true) };
      if (!next.birth) delete next.birth;
      if (!next.death) delete next.death;
      return next;
    }),
  };
}

/** Changes print settings; keys set to undefined are removed (back to their default). */
export function updatePrint(doc: TreeDocument, patch: Partial<PrintSettings>): TreeDocument {
  const print: PrintSettings = { ...DEFAULT_PRINT, ...effectivePrint(doc), ...patch };
  for (const key of Object.keys(patch) as (keyof PrintSettings)[]) {
    if (patch[key] === undefined) delete print[key];
  }
  return { ...doc, print };
}

/** Whether print settings were kept for this person: as the one in the middle, or as their partner beside them. */
function keptFor(s: PrintSettings, personId: string): boolean {
  return s.centerId === personId || (!!personId && s.partnerId === personId);
}

/** The couple print settings were kept for, whichever of them is in the middle: the same for both ways round. */
function coupleKey(centerId: string | null | undefined, partnerId: string | null | undefined): string {
  return [centerId ?? '', partnerId ?? ''].sort().join('|');
}

/** Target-family presets are shared by the same set of families, in any selection order. */
export function printFamilyKey(families?: readonly string[]): string {
  return JSON.stringify([...new Set(families)].sort());
}

export function savedPrintForFamilies(doc: TreeDocument, families?: readonly string[]): PrintSettings | undefined {
  const key = printFamilyKey(families);
  return doc.savedPrints?.find((s) => s.centerId === null && printFamilyKey(s.families) === key);
}

/**
 * The print settings kept for a person, to bring back when they are picked for the middle (see
 * TreeDocument.savedPrints): one kept with them in the middle first, else one with them beside the one in the
 * middle. Someone married twice may have one for each marriage; the first kept is taken.
 */
export function savedPrintOf(doc: TreeDocument, personId: string | null): PrintSettings | undefined {
  const saved = doc.savedPrints ?? [];
  if (personId === null) return savedPrintForFamilies(doc);
  const found = saved.find((s) => s.centerId === personId) ?? saved.find((s) => keptFor(s, personId)) ?? (personId ? sharedPrintFor(doc, personId) : undefined);
  if (found || !personId) return found;
  // Kept without naming the partner (the page chose them): for any partner of the one it was kept for.
  const partners = new Set(doc.families.filter((f) => f.partners.includes(personId)).flatMap((f) => f.partners));
  return saved.find((s) => s.partnerId === undefined && !!s.centerId && partners.has(s.centerId));
}

/**
 * The print settings kept for this couple: the person in the middle with this partner beside them (either way
 * round), or with nobody beside them (null). Settings kept without naming the partner (the page chose them) count
 * for the one in the middle with whoever is beside them, when nothing was kept for the couple itself.
 */
export function savedPrintForCouple(doc: TreeDocument, centerId: string | null, partnerId: string | null | undefined): PrintSettings | undefined {
  const saved = doc.savedPrints ?? [];
  if (centerId === null) return savedPrintOf(doc, null);
  const key = coupleKey(centerId, partnerId);
  return (
    saved.find((s) => s.partnerId !== undefined && coupleKey(s.centerId, s.partnerId) === key) ??
    sharedPrintFor(doc, centerId, partnerId) ??
    saved.find((s) => s.partnerId === undefined && (s.centerId === centerId || (!!partnerId && s.centerId === partnerId)))
  );
}

/** The families of two partners the person is one of (with this partner, when named). */
function coupleFamilies(doc: TreeDocument, personId: string, partnerId?: string): Family[] {
  return doc.families.filter((f) => f.partners.length === 2 && f.partners.includes(personId) && (!partnerId || f.partners.includes(partnerId)));
}

/**
 * Another couple's saved print shared with this one (PrintSettings.sharedWith), as this couple's: the same
 * settings with them highlighted, laid out as the couple it was saved for (PrintSettings.layoutOf). With no partner
 * named, shared with any couple of theirs.
 */
export function sharedPrintFor(doc: TreeDocument, centerId: string, partnerId?: string | null): PrintSettings | undefined {
  if (partnerId === null) return undefined;
  for (const family of coupleFamilies(doc, centerId, partnerId)) {
    const owner = doc.savedPrints?.find((s) => !!s.centerId && s.sharedWith?.includes(family.id));
    if (owner)
      return borrowedPrint(
        owner,
        centerId,
        family.partners.find((p) => p !== centerId)!,
      );
  }
  return undefined;
}

/**
 * Everyone in the couples a couple's saved print shares its layout with (PrintSettings.sharedWith), for the page to
 * keep room round each of them for the frame it has on their print: the page is then the same for all of them.
 */
export function layoutSharers(doc: TreeDocument, centerId: string, partnerId?: string): string[] {
  const key = coupleKey(centerId, partnerId);
  const owner = doc.savedPrints?.find(
    (s) => !!s.centerId && !!s.sharedWith?.length && (coupleKey(s.centerId, s.partnerId) === key || (s.partnerId === undefined && s.centerId === centerId)),
  );
  const shared = new Set(owner?.sharedWith);
  return doc.families.filter((f) => shared.has(f.id)).flatMap((f) => f.partners);
}

/** A saved print as the print of another couple it is shared with: theirs to highlight, its layout. */
function borrowedPrint(owner: PrintSettings, centerId: string, partnerId: string): PrintSettings {
  const { sharedWith: _shared, ...settings } = owner;
  const layoutOf: LayoutCouple = { centerId: owner.centerId! };
  if (owner.partnerId !== undefined) layoutOf.partnerId = owner.partnerId;
  return { ...settings, centerId, partnerId, layoutOf };
}

/** The saved print of the couple a layout is shared from, by its place among the saved prints (-1 when none). */
function ownerIndex(saved: readonly PrintSettings[], of: LayoutCouple): number {
  const key = coupleKey(of.centerId, of.partnerId);
  const exact = saved.findIndex((s) => !!s.centerId && s.partnerId === of.partnerId && coupleKey(s.centerId, s.partnerId) === key);
  return exact >= 0 ? exact : saved.findIndex((s) => s.centerId === of.centerId && s.partnerId === undefined);
}

/** The family of the couple a print is highlighting, when it is a couple's print with both partners named. */
function printFamily(doc: TreeDocument, settings: PrintSettings): Family | undefined {
  if (!settings.centerId || !settings.partnerId) return undefined;
  return coupleFamilies(doc, settings.centerId, settings.partnerId)[0];
}

/**
 * Shares a couple's saved print (`owner`, as kept) with another couple (their family), or stops sharing it: their
 * print then is this one with them highlighted (see sharedPrintFor). What was kept for that couple on its own goes,
 * and so does sharing with them from any other print.
 */
export function sharePrint(doc: TreeDocument, owner: PrintSettings, familyId: string, on = true): TreeDocument {
  if (!owner.centerId) return doc;
  const family = doc.families.find((f) => f.id === familyId);
  if (!family || family.partners.length !== 2) return doc;
  const of: LayoutCouple = { centerId: owner.centerId, partnerId: owner.partnerId };
  if (owner.partnerId === undefined) delete of.partnerId;
  let saved = [...(doc.savedPrints ?? [])];
  const at = ownerIndex(saved, of);
  if (at < 0) return doc;
  const kept = saved[at];
  if (on) {
    const [a, b] = family.partners;
    const own = (s: PrintSettings) => s !== kept && !!s.centerId && s.partnerId !== undefined && coupleKey(s.centerId, s.partnerId) === coupleKey(a, b);
    const elsewhere = (s: PrintSettings): PrintSettings =>
      s === kept || !s.sharedWith?.includes(familyId)
        ? s
        : withShared(
            s,
            s.sharedWith.filter((id) => id !== familyId),
          );
    saved = saved.filter((s) => !own(s)).map(elsewhere);
    const i = saved.indexOf(kept);
    saved[i] = withShared(kept, [...new Set([...(kept.sharedWith ?? []), familyId])]);
  } else {
    saved[at] = withShared(
      kept,
      (kept.sharedWith ?? []).filter((id) => id !== familyId),
    );
  }
  return { ...doc, savedPrints: saved };
}

function withShared(s: PrintSettings, sharedWith: readonly string[]): PrintSettings {
  const next: PrintSettings = { ...s, sharedWith };
  if (!sharedWith.length) delete next.sharedWith;
  return next;
}

/**
 * The print settings kept for the couple in the middle (centerId, and partnerId when it names one): either of
 * them brings it back. Each couple keeps its own, so someone married twice has one for each marriage; only what
 * was kept for this couple before is replaced. Target-family presets are replaced by exact family selection.
 */
export function savePrintFor(doc: TreeDocument, settings: PrintSettings): TreeDocument {
  if (!settings.centerId && settings.centerId !== null) return doc;
  if (settings.centerId && settings.layoutOf) return saveSharedPrint(doc, settings, settings.layoutOf);
  const key = coupleKey(settings.centerId, settings.partnerId);
  const familyKey = printFamilyKey(settings.families);
  const same = (s: PrintSettings) =>
    settings.centerId === null
      ? s.centerId === null && printFamilyKey(s.families) === familyKey
      : s.centerId !== null && (coupleKey(s.centerId, s.partnerId) === key || (s.partnerId === undefined && s.centerId === settings.centerId));
  const all = doc.savedPrints ?? [];
  const rest = all.filter((s) => !same(s));
  // Whoever the print was shared with keeps it.
  const shared = [...new Set(all.filter(same).flatMap((s) => s.sharedWith ?? []))];
  const { sharedWith: _shared, ...kept } = settings;
  return { ...doc, savedPrints: [...rest, shared.length ? { ...kept, sharedWith: shared } : kept] };
}

/**
 * The print of a couple laid out as another's (PrintSettings.layoutOf), saved: as that couple's print, shared
 * with this one. What changed is theirs as well.
 */
function saveSharedPrint(doc: TreeDocument, settings: PrintSettings, of: LayoutCouple): TreeDocument {
  const family = printFamily(doc, settings);
  const { layoutOf: _of, ...rest } = settings;
  const owner: PrintSettings = { ...rest, centerId: of.centerId, partnerId: of.partnerId };
  if (of.partnerId === undefined) delete owner.partnerId;
  const next = savePrintFor(doc, owner);
  if (!family) return next;
  return sharePrint(next, owner, family.id);
}

/** Forgets the preset for the given couple or set of target families. */
export function forgetPrintFor(doc: TreeDocument, kept: PrintSettings): TreeDocument {
  // Shared from another couple: only the sharing goes, their print stays.
  if (kept.centerId && kept.layoutOf) {
    const family = printFamily(doc, kept);
    const at = ownerIndex(doc.savedPrints ?? [], kept.layoutOf);
    return family && at >= 0 ? sharePrint(doc, doc.savedPrints![at], family.id, false) : doc;
  }
  const key = coupleKey(kept.centerId, kept.partnerId);
  const all = doc.savedPrints ?? [];
  const familyKey = printFamilyKey(kept.families);
  const same = (s: PrintSettings) =>
    kept.centerId === null
      ? s.centerId === null && printFamilyKey(s.families) === familyKey
      : s.centerId !== null && s.partnerId === kept.partnerId && coupleKey(s.centerId, s.partnerId) === key;
  const rest = all.filter((s) => s !== kept && !same(s));
  if (rest.length === all.length) return doc;
  const next: TreeDocument = { ...doc, savedPrints: rest };
  if (!rest.length) delete next.savedPrints;
  return next;
}

/** Print settings kept for a couple, made the print's settings. */
export function useSavedPrint(doc: TreeDocument, kept: PrintSettings): TreeDocument {
  // Who was left out is the studio's to hold (it is only kept with the saved print), not a setting of the print at hand.
  const { omitted: _left, sharedWith: _shared, ...print } = kept;
  return { ...doc, print };
}

/**
 * Removes the given families when an edit left them recording nothing: one
 * partner and no children, or no partners and at most one child.
 */
export function cleanupFamilies(doc: TreeDocument, affected: Iterable<string>): TreeDocument {
  const check = new Set(affected);
  const keep = doc.families.filter((f) => {
    if (!check.has(f.id)) return true;
    if (f.partners.length === 0) return f.children.length >= 2;
    if (f.partners.length === 1) return f.children.length >= 1;
    return true;
  });
  return keep.length === doc.families.length ? doc : { ...doc, families: keep };
}

// ---------------------------------------------------------------------------
// helpers

function relationGroup(relation: ChildRelation): 'birth' | 'other' {
  return relation === 'biological' || relation === 'unknown' ? 'birth' : 'other';
}

function resolveSource(doc: TreeDocument, source: PersonSource): { doc: TreeDocument; personId: string } {
  if ('existingId' in source) {
    requirePerson(doc, source.existingId);
    return { doc, personId: source.existingId };
  }
  return addPerson(doc, source.draft);
}

function takenIds(doc: TreeDocument): Set<string> {
  const ids = new Set<string>();
  for (const p of doc.people) ids.add(p.id);
  for (const f of doc.families) ids.add(f.id);
  return ids;
}

function requirePerson(doc: TreeDocument, id: string): Person {
  const p = doc.people.find((x) => x.id === id);
  if (!p) throw new TreeOperationError('person-missing', 'That person is no longer in the tree.');
  return p;
}

function requireFamily(doc: TreeDocument, id: string): Family {
  const f = doc.families.find((x) => x.id === id);
  if (!f) throw new TreeOperationError('family-missing', 'That family is no longer in the tree.');
  return f;
}

function replaceFamily(doc: TreeDocument, family: Family): TreeDocument {
  return { ...doc, families: doc.families.map((f) => (f.id === family.id ? family : f)) };
}

function removeChildFrom(doc: TreeDocument, familyId: string, childId: string): TreeDocument {
  return {
    ...doc,
    families: doc.families.map((f) => (f.id === familyId ? { ...f, children: f.children.filter((c) => c.personId !== childId) } : f)),
  };
}

/** Inserts a child keeping birth order when the dates allow it. */
function insertChild(doc: TreeDocument, familyId: string, child: FamilyChild): TreeDocument {
  const fam = requireFamily(doc, familyId);
  const people = new Map(doc.people.map((p) => [p.id, p]));
  const key = eventSortKey(people.get(child.personId)?.birth);
  const children = [...fam.children];
  let at = children.length;
  if (key !== undefined) {
    for (let i = 0; i < children.length; i++) {
      const other = eventSortKey(people.get(children[i].personId)?.birth);
      if (other !== undefined && other > key) {
        at = i;
        break;
      }
    }
  }
  children.splice(at, 0, child);
  return replaceFamily(doc, { ...fam, children });
}

function withoutKey<T extends object, K extends keyof T>(obj: T, key: K): T {
  const copy = { ...obj };
  delete copy[key];
  return copy;
}
