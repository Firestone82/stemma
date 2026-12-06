/** A box on the page, as shares of its width and height. */
export interface SnapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A line shown while an ornament is moved, as shares of the page. */
export interface SnapLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A gap measured while an ornament is moved: the line across it, and how wide it is on paper. */
export interface SnapGap extends SnapLine {
  mm: number;
}

export interface SnapOptions {
  /** How near (as shares of the page across and down) a box is pulled into line or into a gap. */
  reach: { x: number; y: number };
  /** The gap a box keeps from another beside it when nothing else asks for one, as shares across and down. */
  gap: { x: number; y: number };
  /** How big the page is on paper, in millimetres, for the gaps' widths; none on a page that is not paper. */
  mm: { w: number; h: number } | null;
}

export interface Snapped {
  x: number;
  y: number;
  /** Where the box is lined up with another: down the edges or middles that meet. */
  lines: SnapLine[];
  /** The gaps it keeps from the boxes beside it, with any gap of the same width it was matched to. */
  gaps: SnapGap[];
}

interface Pull {
  at: number;
  lines: SnapLine[];
  gaps: SnapGap[];
}

const overlapsAcross = (a: SnapBox, b: SnapBox) => a.y < b.y + b.h && b.y < a.y + a.h;
const overlapsDown = (a: SnapBox, b: SnapBox) => a.x < b.x + b.w && b.x < a.x + a.w;

/**
 * A box being moved, pulled into line with the boxes about it (their edges and middles) or a gap away from one
 * beside it: the usual gap, or one as wide as a gap already between two of them. Across and down each pull on
 * their own; the nearest pull within reach wins. What it lined up with, and the gaps, come back to be shown.
 */
export function snapBox(box: SnapBox, others: readonly SnapBox[], opts: SnapOptions): Snapped {
  const x = pull(box, others, opts, 'x');
  const at = { ...box, x: x?.at ?? box.x };
  const y = pull(at, others, opts, 'y');
  const done = { ...at, y: y?.at ?? box.y };
  // A gap across measured once the box is also where it goes down, and the other way round.
  const xs = x ? pull(done, others, opts, 'x') : undefined;
  const ys = y ? pull(done, others, opts, 'y') : undefined;
  return { x: done.x, y: done.y, lines: [...(xs?.lines ?? []), ...(ys?.lines ?? [])], gaps: [...(xs?.gaps ?? []), ...(ys?.gaps ?? [])] };
}

function pull(box: SnapBox, others: readonly SnapBox[], opts: SnapOptions, axis: 'x' | 'y'): Pull | undefined {
  const across = axis === 'x';
  const pos = (b: SnapBox) => (across ? b.x : b.y);
  const len = (b: SnapBox) => (across ? b.w : b.h);
  const side = across ? overlapsAcross : overlapsDown;
  const mm = opts.mm ? (across ? opts.mm.w : opts.mm.h) : 0;
  const here = pos(box);
  const reach = across ? opts.reach.x : opts.reach.y;
  const candidates: Pull[] = [];
  const touching: Pull[] = [];
  // A line down (or across) the page at `v`, as long as the two boxes reach.
  const lineAt = (v: number, o: SnapBox, b: SnapBox): SnapLine => {
    const from = Math.min(across ? o.y : o.x, across ? b.y : b.x);
    const to = Math.max(across ? o.y + o.h : o.x + o.w, across ? b.y + b.h : b.x + b.w);
    return across ? { x1: v, y1: from, x2: v, y2: to } : { x1: from, y1: v, x2: to, y2: v };
  };
  // A gap from `a` to `b` (a before b), measured across the middle of where the two overlap.
  const gapLine = (a: SnapBox, b: SnapBox): SnapGap => {
    const lo = Math.max(across ? a.y : a.x, across ? b.y : b.x);
    const hi = Math.min(across ? a.y + a.h : a.x + a.w, across ? b.y + b.h : b.x + b.w);
    const mid = (lo + hi) / 2;
    const from = pos(a) + len(a);
    const to = pos(b);
    const width = Math.round((to - from) * mm * 10) / 10;
    return across ? { x1: from, y1: mid, x2: to, y2: mid, mm: width } : { x1: mid, y1: from, x2: mid, y2: to, mm: width };
  };
  // Gaps already between two boxes side by side, to be matched.
  const gaps: { g: number; line: SnapGap }[] = [{ g: across ? opts.gap.x : opts.gap.y, line: undefined as unknown as SnapGap }];
  for (const a of others)
    for (const b of others) {
      const g = pos(b) - pos(a) - len(a);
      if (a !== b && g > 0 && side(a, b) && !others.some((c) => c !== a && c !== b && side(a, c) && pos(c) > pos(a) && pos(c) < pos(b))) {
        gaps.push({ g, line: gapLine(a, b) });
      }
    }
  for (const o of others) {
    for (const [v, at] of [
      [pos(o), pos(o)],
      [pos(o) + len(o), pos(o) + len(o) - len(box)],
      [pos(o) + len(o) / 2, pos(o) + len(o) / 2 - len(box) / 2],
      [pos(o), pos(o) - len(box)],
      [pos(o) + len(o), pos(o) + len(o)],
    ] as const) {
      if (Math.abs(at - here) < reach) {
        const moved = across ? { ...box, x: at } : { ...box, y: at };
        const candidate = { at, lines: [lineAt(v, o, moved)], gaps: [] };
        candidates.push(candidate);
        if (side(box, o) && (at === pos(o) - len(box) || at === pos(o) + len(o)) && Math.abs(at - here) < reach / 3) {
          touching.push(candidate);
        }
      }
    }
    if (!side(box, o)) continue;
    for (const { g, line } of gaps) {
      for (const at of [pos(o) + len(o) + g, pos(o) - g - len(box)]) {
        if (Math.abs(at - here) >= reach) continue;
        const moved = across ? { ...box, x: at } : { ...box, y: at };
        const measured = at > pos(o) ? gapLine(o, moved) : gapLine(moved, o);
        candidates.push({ at, lines: [], gaps: line ? [measured, line] : [measured] });
      }
    }
  }
  const best = (touching.length ? touching : candidates).sort((a, b) => Math.abs(a.at - here) - Math.abs(b.at - here))[0];
  if (!best) return undefined;
  // Every edge and gap that meets at the same place is shown.
  const same = candidates.filter((c) => Math.abs(c.at - best.at) < 1e-6);
  return {
    at: best.at,
    lines: same.flatMap((c) => c.lines),
    gaps: same.flatMap((c) => c.gaps).filter((g, i, all) => all.findIndex((o) => o.x1 === g.x1 && o.y1 === g.y1 && o.x2 === g.x2 && o.y2 === g.y2) === i),
  };
}

const EPS = 1e-6;
/** Whether two boxes cover some of the same page (only touching does not count). */
export const overlap = (a: SnapBox, b: SnapBox) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;

/**
 * A box moved off the boxes it must not cover, as short a way as it can go: up against the side of one of them,
 * inside `area`. `axes` says which ways it may go (one standing on the border only along it). Where there is no
 * room, it stays where it is.
 */
export function separate(box: SnapBox, blockers: readonly SnapBox[], area: SnapBox, axes: { x: boolean; y: boolean }): { x: number; y: number } {
  if (!blockers.some((b) => overlap(box, b))) return { x: box.x, y: box.y };
  const xs = [box.x, ...(axes.x ? blockers.flatMap((b) => [b.x - box.w, b.x + b.w]).concat([area.x, area.x + area.w - box.w]) : [])];
  const ys = [box.y, ...(axes.y ? blockers.flatMap((b) => [b.y - box.h, b.y + b.h]).concat([area.y, area.y + area.h - box.h]) : [])];
  let best: { x: number; y: number; d: number } | undefined;
  for (const x of xs) {
    if (x < area.x - EPS || x + box.w > area.x + area.w + EPS) continue;
    for (const y of ys) {
      if (y < area.y - EPS || y + box.h > area.y + area.h + EPS) continue;
      const d = Math.hypot(x - box.x, y - box.y);
      if (best && d >= best.d) continue;
      const at = { ...box, x, y };
      if (!blockers.some((b) => overlap(at, b))) best = { x, y, d };
    }
  }
  return best ? { x: best.x, y: best.y } : { x: box.x, y: box.y };
}
