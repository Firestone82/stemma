/** A card's place on the chart, as far as the families' backgrounds need it. */
export interface PatchCard {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Cover the cards in each row with padded rectangles. Only neighbours whose padding reaches across the gap are
 * joined. Different rows keep their own widths, including where a family steps sideways between generations.
 */
export function familyPatches(cards: readonly PatchCard[], pad: number): Box[] {
  const rows: Box[] = [];
  const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
  for (const c of sorted) {
    const last = rows.at(-1);
    if (last && last.y === c.y && last.h === c.h && c.x <= last.x + last.w + 2 * pad) {
      last.w = Math.max(last.w, c.x + c.w - last.x);
    } else {
      rows.push({ x: c.x, y: c.y, w: c.w, h: c.h });
    }
  }
  return rows.map((r) => ({ x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad }));
}

export interface FamilyPatch {
  tincture: string;
  boxes: Box[];
}

/** A card may belong to two backgrounds, for example when it has married into another family. */
export function familyBackgrounds(cards: readonly PatchCard[], families: readonly (readonly string[])[], pad: number): FamilyPatch[] {
  const by = new Map<string, PatchCard[]>();
  cards.forEach((card, index) => {
    for (const tincture of families[index] ?? []) {
      const row = by.get(tincture) ?? [];
      row.push(card);
      by.set(tincture, row);
    }
  });
  return [...by].map(([tincture, members]) => ({ tincture, boxes: familyPatches(members, pad) }));
}

/** A piece of the families' backgrounds as drawn: one family's colour, or (`with`) stripes of two. */
export interface Painted {
  tincture: string;
  with?: string;
  box: Box;
}

/**
 * The families' backgrounds as plain rectangles that never overlap, each in one family's colour or striped in
 * two: what `familyBackgrounds` says, worked out once, so the chart draws them without masks or layers that
 * would have to be worked out again at every step of a zoom.
 */
export function paintBackgrounds(patches: readonly FamilyPatch[]): Painted[] {
  const out: Painted[] = [];
  const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const holds = (b: Box, x: number, y: number) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
  patches.forEach((p, i) => {
    // Other families' boxes that reach into this family's: shared, and striped there.
    const others = patches.flatMap((q, j) => (j === i ? [] : q.boxes.filter((b) => p.boxes.some((o) => meet(o, b))).map((box) => ({ box, j }))));
    const pieces = [...p.boxes, ...others.map((o) => o.box)];
    const xs = [...new Set(pieces.flatMap((b) => [b.x, b.x + b.w]))].sort((a, b) => a - b);
    const ys = [...new Set(pieces.flatMap((b) => [b.y, b.y + b.h]))].sort((a, b) => a - b);
    for (let r = 0; r + 1 < ys.length; r++) {
      const y = (ys[r] + ys[r + 1]) / 2;
      let run: Painted | undefined;
      for (let c = 0; c + 1 < xs.length; c++) {
        const x = (xs[c] + xs[c + 1]) / 2;
        const inBox = p.boxes.some((b) => holds(b, x, y));
        let paint: Painted | undefined;
        if (inBox) {
          const shared = others.find((o) => holds(o.box, x, y));
          // A piece two families share is drawn once, striped, by the first of them.
          if (!shared) paint = { tincture: p.tincture, box: { x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] } };
          else if (i < shared.j)
            paint = { tincture: p.tincture, with: patches[shared.j].tincture, box: { x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] } };
        }
        // Side by side and alike: one rectangle.
        if (paint && run && run.with === paint.with && Math.abs(run.box.x + run.box.w - paint.box.x) < 0.01) run.box.w += paint.box.w;
        else {
          run = paint;
          if (paint) out.push(paint);
        }
      }
    }
  });
  return out;
}
