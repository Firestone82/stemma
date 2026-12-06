import { DecorationKind, LegacyDecorationKind } from '../model/types';
import { CHRONICLE_VARIANTS } from './chronicle-motifs';
import { LEGACY_VARIANTS } from './legacy-motifs';
import { Motif } from './motif';

export { INK } from './motif';
export type { Motif, MotifRoot } from './motif';

/**
 * Each drawing's variants, the drawing itself first: all of a kind grow from the same side and are drawn alike.
 * The chronicle set is the one offered; the first set's drawings stay here under their own names so that prints
 * saved with them open as they were.
 */
export const VARIANTS: Readonly<Record<DecorationKind, readonly Motif[]>> = { ...LEGACY_VARIANTS, ...CHRONICLE_VARIANTS };

/** Each kind's own drawing. */
export const MOTIFS: Readonly<Record<DecorationKind, Motif>> = Object.fromEntries(Object.entries(VARIANTS).map(([kind, all]) => [kind, all[0]])) as Record<
  DecorationKind,
  Motif
>;

/** Whether a drawing is one of the first set's. */
export function isLegacyKind(kind: DecorationKind): kind is LegacyDecorationKind {
  return kind in LEGACY_VARIANTS;
}

/** The drawing an ornament is drawn with: its kind's, in the variant asked for (the first when there is no such one). */
export function motifOf(d: { kind: DecorationKind; variant?: number }): Motif {
  const all = VARIANTS[d.kind];
  return all[d.variant ?? 0] ?? all[0];
}

/** The side of the page a motif grows from, as it is placed (a mirrored bough grows from the right). */
export function rootSide(kind: DecorationKind, flip = false): 'left' | 'right' | 'bottom' | 'top' | null {
  const root = MOTIFS[kind].root;
  return root === 'left' && flip ? 'right' : root;
}
