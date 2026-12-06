import { holderKey } from '../../core/layout/moves';
import { TreeIndex } from '../../core/model/tree-index';

/**
 * Of the people whose cards are moved together, those who are moved themselves: the others already go with one
 * of them, as what hangs under a moved card follows it (see applyMoves). Someone goes with their parents on the
 * page, and someone with no parents on it goes with their partner (a couple moves as one), all the way up. Of
 * two who would each go with the other (a couple at the top), the one listed first is moved. A question-mark card
 * (by holderKey) is moved itself, and its children go with it.
 */
export function leaders(index: TreeIndex, shown: ReadonlySet<string>, ids: readonly string[]): string[] {
  const picked = new Set(ids);
  /** Everyone above someone on the page that they go with when that one is moved. */
  const above = (id: string): Set<string> => {
    const out = new Set<string>();
    const todo = [id];
    while (todo.length) {
      const at = todo.pop()!;
      // The question mark over their parents' family, when that is picked.
      for (const f of index.parentFamilies(at)) out.add(holderKey(f.id));
      const parents = index.parents(at).filter((p) => shown.has(p.id));
      const up = parents.length ? parents : index.partners(at).filter((p) => shown.has(p.id));
      for (const p of up) {
        if (p.id === id || out.has(p.id)) continue;
        out.add(p.id);
        todo.push(p.id);
      }
    }
    return out;
  };
  const ups = new Map(ids.map((id) => [id, above(id)]));
  return ids.filter((id, i) => {
    for (const other of ups.get(id)!) {
      if (!picked.has(other)) continue;
      // Each goes with the other: the first of the two is moved.
      const mutual = ups.get(other)!.has(id);
      if (!mutual || ids.indexOf(other) < i) return false;
    }
    return true;
  });
}
