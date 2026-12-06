/**
 * Where a card dragged about the print preview is pulled to: into line with the cards about it (their edges and
 * middles), the layout's gap away from a card beside it, as far from one as two others already stand apart, into
 * the middle of the room between two cards, or onto a line running past (its middle on the line). Across and down
 * each pull on their own; the nearest pull within reach wins. All in the layout's units.
 */

/** A card on the page: who it is and where. */
export interface SnapCard {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A straight stretch of a line: upright (x1 = x2) or level (y1 = y2). */
export interface SnapStretch {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A guide shown while a card is moved: the edge or middle it is in line with. */
export interface CardGuide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A gap measured while a card is moved: the line across it and how wide it is, in the layout's units. */
export interface CardGapGuide extends CardGuide {
  width: number;
}

export interface CardSnapOptions {
  /** How near (in the layout's units) the card is pulled into line or into a gap. */
  reach: number;
  /** The gap the layout keeps between the card moved and one beside it (partners, brothers and sisters, families). */
  gapFor?: (otherId: string) => number | undefined;
  /** Stretches of the lines on the page that stay where they are. */
  lines?: readonly SnapStretch[];
}

export interface CardSnapped {
  x: number;
  y: number;
  /** Whether it was pulled across, and down. */
  pulledX: boolean;
  pulledY: boolean;
  lines: CardGuide[];
  gaps: CardGapGuide[];
}

interface Pull {
  at: number;
  lines: CardGuide[];
  gaps: CardGapGuide[];
}

type Box = Omit<SnapCard, 'id'>;
type Axis = 'x' | 'y';

const EPS = 1e-6;

/** The card `box` pulled into place among `others`; with nothing within reach it stays where it is. */
export function snapCard(box: Box, others: readonly SnapCard[], opts: CardSnapOptions): CardSnapped {
  const x = pull(box, others, opts, 'x');
  const across = { ...box, x: x?.at ?? box.x };
  const y = pull(across, others, opts, 'y');
  const done = { ...across, y: y?.at ?? box.y };
  // Measured again once the card is where it goes both ways, so the guides reach the cards they meet.
  const shown = (axis: Axis, p: Pull | undefined) => {
    if (!p) return undefined;
    const again = pull(done, others, opts, axis);
    return again && Math.abs(again.at - p.at) < EPS ? again : p;
  };
  const xs = shown('x', x);
  const ys = shown('y', y);
  return {
    x: done.x,
    y: done.y,
    pulledX: !!x,
    pulledY: !!y,
    lines: [...(xs?.lines ?? []), ...(ys?.lines ?? [])],
    gaps: [...(xs?.gaps ?? []), ...(ys?.gaps ?? [])],
  };
}

function pull(box: Box, others: readonly SnapCard[], opts: CardSnapOptions, axis: Axis): Pull | undefined {
  const across = axis === 'x';
  const pos = (b: Box) => (across ? b.x : b.y);
  const len = (b: Box) => (across ? b.w : b.h);
  const crossPos = (b: Box) => (across ? b.y : b.x);
  const crossLen = (b: Box) => (across ? b.h : b.w);
  // Side by side along the axis: they share some of the other way.
  const beside = (a: Box, b: Box) => crossPos(a) < crossPos(b) + crossLen(b) - EPS && crossPos(b) < crossPos(a) + crossLen(a) - EPS;
  const set = (at: number): Box => (across ? { ...box, x: at } : { ...box, y: at });
  const here = pos(box);
  const candidates: Pull[] = [];
  const near = (at: number) => Math.abs(at - here) < opts.reach;

  // A guide along the axis's cross direction at `v`, as long as the boxes reach.
  const lineAt = (v: number, ...boxes: Box[]): CardGuide => {
    const from = Math.min(...boxes.map(crossPos));
    const to = Math.max(...boxes.map((b) => crossPos(b) + crossLen(b)));
    return across ? { x1: v, y1: from, x2: v, y2: to } : { x1: from, y1: v, x2: to, y2: v };
  };
  // The gap from `a` to `b` (a before b), measured across the middle of where the two overlap.
  const gapLine = (a: Box, b: Box): CardGapGuide => {
    const lo = Math.max(crossPos(a), crossPos(b));
    const hi = Math.min(crossPos(a) + crossLen(a), crossPos(b) + crossLen(b));
    const mid = (lo + hi) / 2;
    const from = pos(a) + len(a);
    const to = pos(b);
    return across ? { x1: from, y1: mid, x2: to, y2: mid, width: to - from } : { x1: mid, y1: from, x2: mid, y2: to, width: to - from };
  };
  // The next card on from `a` the way the axis runs, beside it: none between the two.
  const nextTo = (a: Box, b: Box) => !others.some((c) => c !== a && c !== b && beside(a, c) && pos(c) > pos(a) && pos(c) < pos(b));

  // Gaps already between two cards side by side, to be matched.
  const gaps: { g: number; line: CardGapGuide }[] = [];
  for (const a of others)
    for (const b of others) {
      const g = pos(b) - pos(a) - len(a);
      if (a !== b && g > EPS && beside(a, b) && nextTo(a, b)) gaps.push({ g, line: gapLine(a, b) });
    }

  for (const o of others) {
    // In line with its edges or its middle.
    // Where the two are as long, all three meet at once: only the middle is drawn.
    const edges = [
      [pos(o) + len(o) / 2, pos(o) + len(o) / 2 - len(box) / 2],
      [pos(o), pos(o)],
      [pos(o) + len(o), pos(o) + len(o) - len(box)],
    ] as const;
    edges.forEach(([v, at], i) => {
      if (near(at) && !edges.slice(0, i).some(([, other]) => Math.abs(other - at) < 1e-3)) candidates.push({ at, lines: [lineAt(v, o, set(at))], gaps: [] });
    });
    if (!beside(box, o)) continue;
    // Beside it: the layout's gap (across only), or a gap as wide as one already between two cards.
    const wants: { g: number; line?: CardGapGuide }[] = [...gaps];
    const usual = across ? opts.gapFor?.(o.id) : undefined;
    if (usual !== undefined) wants.push({ g: usual });
    for (const { g, line } of wants) {
      for (const at of [pos(o) + len(o) + g, pos(o) - g - len(box)]) {
        if (!near(at)) continue;
        const moved = set(at);
        const measured = at > pos(o) ? gapLine(o, moved) : gapLine(moved, o);
        candidates.push({ at, lines: [], gaps: line ? [measured, line] : [measured] });
      }
    }
  }

  // In the middle of the room between the two cards either side of it.
  for (const a of others)
    for (const b of others) {
      if (a === b || !beside(box, a) || !beside(box, b) || pos(b) <= pos(a)) continue;
      const room = pos(b) - pos(a) - len(a);
      if (room <= len(box)) continue;
      const at = pos(a) + len(a) + (room - len(box)) / 2;
      if (!near(at)) continue;
      const moved = set(at);
      if (others.some((c) => c !== a && c !== b && beside(moved, c) && pos(c) > pos(a) && pos(c) < pos(b))) continue;
      candidates.push({ at, lines: [], gaps: [gapLine(a, moved), gapLine(moved, b)] });
    }

  // Its middle on a line running past it: an upright stretch across, a level one down.
  for (const s of opts.lines ?? []) {
    const upright = Math.abs(s.x1 - s.x2) < EPS;
    if (upright !== across) continue;
    const v = across ? s.x1 : s.y1;
    const [lo, hi] = across ? [Math.min(s.y1, s.y2), Math.max(s.y1, s.y2)] : [Math.min(s.x1, s.x2), Math.max(s.x1, s.x2)];
    if (hi - lo < EPS) continue;
    // Only a line that comes near the card the other way: it runs past it, or ends just short of it.
    const reachOver = crossLen(box) * 1.5;
    if (hi < crossPos(box) - reachOver || lo > crossPos(box) + crossLen(box) + reachOver) continue;
    const at = v - len(box) / 2;
    if (!near(at)) continue;
    const from = Math.min(lo, crossPos(box));
    const to = Math.max(hi, crossPos(box) + crossLen(box));
    candidates.push({ at, lines: [across ? { x1: v, y1: from, x2: v, y2: to } : { x1: from, y1: v, x2: to, y2: v }], gaps: [] });
  }

  const best = candidates.sort((a, b) => Math.abs(a.at - here) - Math.abs(b.at - here))[0];
  if (!best) return undefined;
  // Every edge, gap and line that meets at the same place is shown.
  const same = candidates.filter((c) => Math.abs(c.at - best.at) < 1e-3);
  // Guides along the same line, to several cards, drawn as one.
  const merged = (list: CardGuide[]) => {
    const out: CardGuide[] = [];
    for (const l of list) {
      const upright = Math.abs(l.x1 - l.x2) < 1e-3;
      const same = out.find((o) =>
        upright ? Math.abs(o.x1 - o.x2) < 1e-3 && Math.abs(o.x1 - l.x1) < 1e-3 : Math.abs(o.y1 - o.y2) < 1e-3 && Math.abs(o.y1 - l.y1) < 1e-3,
      );
      if (!same) out.push({ ...l });
      else if (upright) [same.y1, same.y2] = [Math.min(same.y1, same.y2, l.y1, l.y2), Math.max(same.y1, same.y2, l.y1, l.y2)];
      else [same.x1, same.x2] = [Math.min(same.x1, same.x2, l.x1, l.x2), Math.max(same.x1, same.x2, l.x1, l.x2)];
    }
    return out;
  };
  const unique = <T extends CardGuide>(list: T[]) =>
    list.filter(
      (g, i, all) =>
        all.findIndex((o) => Math.abs(o.x1 - g.x1) < 1e-3 && Math.abs(o.y1 - g.y1) < 1e-3 && Math.abs(o.x2 - g.x2) < 1e-3 && Math.abs(o.y2 - g.y2) < 1e-3) ===
        i,
    );
  return { at: best.at, lines: merged(same.flatMap((c) => c.lines)), gaps: unique(same.flatMap((c) => c.gaps)) };
}

/** The straight stretches of lines (each a list of points), upright and level ones only. */
export function stretchesOf(lines: readonly (readonly { x: number; y: number }[])[]): SnapStretch[] {
  const out: SnapStretch[] = [];
  for (const points of lines)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01) out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
  return out;
}
