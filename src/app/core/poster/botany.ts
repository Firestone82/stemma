import { el, n } from './svg';

/*
 * A pen for botanical line drawings in the manner of an old family chronicle: smooth stems through a few points,
 * leaves of several shapes on short stalks, flowers, berries, buds and fronds. Every line is drawn at one of four
 * weights, heaviest first: main stems, shoots, leaves and petals, fine detail (veins, stamens, stalks of florets).
 */

export interface Pt {
  x: number;
  y: number;
}

/** A point on a stem and the way the stem runs there, in degrees (0 to the right, 90 down). */
export interface At extends Pt {
  deg: number;
}

export type Weight = 'stem' | 'shoot' | 'leaf' | 'petal' | 'fine';

/** The weights, in the drawing's units. */
export const WEIGHTS: Readonly<Record<Weight, number>> = {
  stem: 3.2,
  shoot: 2.1,
  leaf: 1.55,
  petal: 1.2,
  fine: 0.9,
};

/**
 * The inks: no colour, only warm greys that sit on the page's brown paper, the heavier lines a little darker, the
 * fine detail a little lighter, as a pen drawing gets.
 */
export const GREYS: Readonly<Record<Weight, string>> = {
  stem: '#55514c',
  shoot: '#5b5752',
  leaf: '#625e58',
  petal: '#67635d',
  fine: '#6f6b65',
};

const rad = (deg: number) => (deg * Math.PI) / 180;
export const p = (q: Pt) => `${n(q.x)},${n(q.y)}`;
export const polar = (c: Pt, r: number, deg: number): Pt => ({ x: c.x + r * Math.cos(rad(deg)), y: c.y + r * Math.sin(rad(deg)) });

/** The same numbers for the same seed every time, so a drawing comes out the same whenever it is drawn. */
export function random(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth stem through the points, and where along it (0 at its start, 1 at its end) each point is. */
export interface Curve {
  d: string;
  at(t: number): At;
  length: number;
}

/** Catmull-Rom through the points, as cubic Béziers; sampled so that `at` walks it evenly. */
export function curve(points: readonly Pt[]): Curve {
  const pts = points.length > 1 ? points : [points[0], points[0]];
  const segments: [Pt, Pt, Pt, Pt][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const before = pts[i - 1] ?? { x: 2 * a.x - b.x, y: 2 * a.y - b.y };
    const after = pts[i + 2] ?? { x: 2 * b.x - a.x, y: 2 * b.y - a.y };
    segments.push([a, { x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 }, { x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 }, b]);
  }
  const samples: Pt[] = [];
  for (const [a, b, c, d] of segments) {
    for (let k = samples.length ? 1 : 0; k <= 20; k++) {
      const t = k / 20;
      const u = 1 - t;
      samples.push({
        x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
        y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
      });
    }
  }
  const lengths = [0];
  for (let i = 1; i < samples.length; i++) lengths.push(lengths[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
  const length = lengths[lengths.length - 1] || 1;
  const d = `M${p(pts[0])}` + segments.map(([, b, c, e]) => `C${p(b)} ${p(c)} ${p(e)}`).join('');
  return {
    d,
    length,
    at(t: number): At {
      const want = Math.min(1, Math.max(0, t)) * length;
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < want) i++;
      const a = samples[i - 1];
      const b = samples[i];
      const span = lengths[i] - lengths[i - 1] || 1;
      const f = (want - lengths[i - 1]) / span;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    },
  };
}

/** A closed smooth outline through the points. */
export function closed(points: readonly Pt[]): string {
  const k = points.length;
  let d = `M${p(points[0])}`;
  for (let i = 0; i < k; i++) {
    const a = points[i];
    const b = points[(i + 1) % k];
    const before = points[(i - 1 + k) % k];
    const after = points[(i + 2) % k];
    d += `C${p({ x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 })} ${p({ x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 })} ${p(b)}`;
  }
  return d + 'Z';
}

/** A circle as a path. */
export function ring(c: Pt, r: number): string {
  return `M${n(c.x + r)},${n(c.y)}A${n(r)},${n(r)} 0 1 0 ${n(c.x - r)},${n(c.y)}A${n(r)},${n(r)} 0 1 0 ${n(c.x + r)},${n(c.y)}Z`;
}

/** An ellipse along `deg` as a path. */
export function oval(c: Pt, rx: number, ry: number, deg: number): string {
  const a = polar(c, rx, deg);
  const b = polar(c, rx, deg + 180);
  return `M${p(a)}A${n(rx)},${n(ry)} ${n(deg)} 1 0 ${p(b)}A${n(rx)},${n(ry)} ${n(deg)} 1 0 ${p(a)}Z`;
}

/** The outline of a simple leaf: where it is widest and how wide, near its foot and near its tip (shares of its length). */
export interface LeafShape {
  foot: [number, number];
  tip: [number, number];
}

export const LEAF: Readonly<Record<'lance' | 'ovate' | 'elliptic' | 'laurel' | 'willow' | 'round' | 'narrow' | 'petal' | 'pinna', LeafShape>> = {
  lance: { foot: [0.22, 0.22], tip: [0.66, 0.16] },
  ovate: { foot: [0.16, 0.46], tip: [0.62, 0.34] },
  elliptic: { foot: [0.24, 0.34], tip: [0.74, 0.27] },
  laurel: { foot: [0.28, 0.26], tip: [0.74, 0.2] },
  willow: { foot: [0.2, 0.13], tip: [0.68, 0.1] },
  round: { foot: [0.1, 0.62], tip: [0.78, 0.56] },
  narrow: { foot: [0.2, 0.09], tip: [0.7, 0.07] },
  petal: { foot: [0.1, 0.44], tip: [0.86, 0.5] },
  pinna: { foot: [0.18, 0.26], tip: [0.62, 0.2] },
};

/** Lobed leaves, as points round them with the leaf one long, its foot at 0,0 and its tip at 1,0. */
export const LOBED: Readonly<Record<'ivy' | 'ivy3' | 'heart' | 'oak', readonly [number, number][]>> = {
  ivy: [
    [0.06, 0],
    [-0.02, 0.2],
    [0.1, 0.46],
    [0.3, 0.3],
    [0.5, 0.44],
    [0.6, 0.2],
    [1, 0],
    [0.6, -0.2],
    [0.5, -0.44],
    [0.3, -0.3],
    [0.1, -0.46],
    [-0.02, -0.2],
  ],
  ivy3: [
    [0.06, 0],
    [-0.02, 0.24],
    [0.28, 0.5],
    [0.46, 0.24],
    [1, 0],
    [0.46, -0.24],
    [0.28, -0.5],
    [-0.02, -0.24],
  ],
  heart: [
    [0.08, 0],
    [-0.04, 0.24],
    [0.2, 0.42],
    [0.6, 0.3],
    [1, 0],
    [0.6, -0.3],
    [0.2, -0.42],
    [-0.04, -0.24],
  ],
  oak: [
    [0, 0],
    [0.06, 0.13],
    [0.16, 0.1],
    [0.25, 0.27],
    [0.36, 0.14],
    [0.48, 0.33],
    [0.59, 0.16],
    [0.71, 0.3],
    [0.81, 0.14],
    [0.91, 0.17],
    [1, 0],
    [0.91, -0.17],
    [0.81, -0.14],
    [0.71, -0.3],
    [0.59, -0.16],
    [0.48, -0.33],
    [0.36, -0.14],
    [0.25, -0.27],
    [0.16, -0.1],
    [0.06, -0.13],
  ],
};

/** Where the veins of a lobed leaf run to, from a little above its foot. */
const VEINS: Readonly<Record<'ivy' | 'ivy3' | 'heart' | 'oak', readonly [number, number][]>> = {
  ivy: [
    [0.9, 0],
    [0.46, 0.38],
    [0.46, -0.38],
    [0.12, 0.38],
    [0.12, -0.38],
  ],
  ivy3: [
    [0.9, 0],
    [0.28, 0.42],
    [0.28, -0.42],
  ],
  heart: [[0.88, 0]],
  oak: [[0.9, 0]],
};

/** A drawing in progress: its lines kept by weight, written out heaviest first. */
export class Sketch {
  private readonly lines: Record<Weight, string[]> = { stem: [], shoot: [], leaf: [], petal: [], fine: [] };

  add(weight: Weight, d: string): void {
    if (d) this.lines[weight].push(d);
  }

  /** A stem through the points, at the weight given: what grows on it is placed along what this returns. */
  stem(points: readonly Pt[], weight: Weight = 'stem'): Curve {
    const c = curve(points);
    this.add(weight, c.d);
    return c;
  }

  /**
   * A leaf on a stalk `stalk` long from `at` (which is on its stem, so the two join), pointing `deg`, its blade
   * `len` long; `bend` curls it to one side (a share of its length).
   */
  leaf(at: Pt, deg: number, len: number, shape: LeafShape = LEAF.elliptic, bend = 0, stalk = 0, rib = false): Pt {
    const foot = polar(at, stalk, deg);
    if (stalk > 0) this.add('fine', `M${p(at)}L${p(foot)}`);
    const u = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const v = { x: -u.y, y: u.x };
    const w = (a: number, b: number) => p({ x: foot.x + len * (a * u.x + b * v.x), y: foot.y + len * (a * u.y + b * v.y) });
    const [fa, fw] = shape.foot;
    const [ta, tw] = shape.tip;
    const b = bend;
    this.add('leaf', `M${p(foot)}C${w(fa, fw + b * fa)} ${w(ta, tw + b * ta)} ${w(1, b)}C${w(ta, -tw + b * ta)} ${w(fa, -fw + b * fa)} ${p(foot)}Z`);
    if (rib) this.add('fine', `M${p(foot)}Q${w(0.5, b * 0.62)} ${w(0.84, b * 0.88)}`);
    return polar(foot, len, deg);
  }

  /** A petal: a leaf's outline at a petal's weight, without its midrib. */
  petal(at: Pt, deg: number, len: number, shape: LeafShape = LEAF.petal, bend = 0): void {
    const u = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const v = { x: -u.y, y: u.x };
    const w = (a: number, b: number) => p({ x: at.x + len * (a * u.x + b * v.x), y: at.y + len * (a * u.y + b * v.y) });
    const [fa, fw] = shape.foot;
    const [ta, tw] = shape.tip;
    this.add(
      'petal',
      `M${p(at)}C${w(fa, fw + bend * fa)} ${w(ta, tw + bend * ta)} ${w(1, bend)}C${w(ta, -tw + bend * ta)} ${w(fa, -fw + bend * fa)} ${p(at)}Z`,
    );
  }

  /** A lobed leaf (ivy, a heart, oak) on a stalk from `at`, pointing `deg`, `len` long. */
  lobed(at: Pt, deg: number, len: number, kind: 'ivy' | 'ivy3' | 'heart' | 'oak', stalk = 0): void {
    const foot = polar(at, stalk, deg);
    if (stalk > 0) this.add('shoot', `M${p(at)}L${p(foot)}`);
    const u = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const v = { x: -u.y, y: u.x };
    const w = (a: number, b: number): Pt => ({ x: foot.x + len * (a * u.x + b * v.x), y: foot.y + len * (a * u.y + b * v.y) });
    this.add('leaf', closed(LOBED[kind].map(([a, b]) => w(a, b))));
    const from = w(kind === 'oak' ? 0 : 0.12, 0);
    this.add('fine', VEINS[kind].map(([a, b]) => `M${p(from)}L${p(w(a, b))}`).join(''));
  }

  /** Leaves along a stem, from `from` to `to` of its length: by turns or in pairs, each `spread` off the stem. */
  leaves(
    c: Curve,
    o: {
      from: number;
      to: number;
      count: number;
      len: (t: number, i: number) => number;
      spread: number;
      pairs?: boolean;
      shape?: LeafShape;
      bend?: number;
      stalk?: number;
      /** Which side the first leaf is on: 1 or -1. */
      side?: number;
      /** A leaf at the tip too. */
      tip?: number;
    },
  ): void {
    for (let i = 0; i < o.count; i++) {
      const t = o.count === 1 ? o.from : o.from + ((o.to - o.from) * i) / (o.count - 1);
      const at = c.at(t);
      const sides = o.pairs ? [1, -1] : [(o.side ?? 1) * (i % 2 ? -1 : 1)];
      for (const side of sides) {
        this.leaf(at, at.deg + side * o.spread, o.len(t, i), o.shape, -side * (o.bend ?? 0.1), o.stalk ?? 0);
      }
    }
    if (o.tip) {
      const end = c.at(1);
      this.leaf(end, end.deg, o.tip, o.shape, 0, 0);
    }
  }

  /** A wild rose seen from the front: five notched petals, stamens about its middle. */
  rose(c: Pt, r: number, turn = 0): void {
    const inner = r * 0.3;
    for (let i = 0; i < 5; i++) {
      const a = turn + i * 72 - 90;
      this.add(
        'petal',
        `M${p(polar(c, inner, a - 28))}C${p(polar(c, r * 1.12, a - 40))} ${p(polar(c, r * 1.08, a - 10))} ${p(polar(c, r * 0.9, a))}` +
          `C${p(polar(c, r * 1.08, a + 10))} ${p(polar(c, r * 1.12, a + 40))} ${p(polar(c, inner, a + 28))}`,
      );
    }
    this.add('petal', ring(c, inner * 0.62));
    this.add(
      'fine',
      Array.from({ length: 10 }, (_, i) => `M${p(polar(c, inner * 0.7, i * 36 + turn))}L${p(polar(c, inner * 1.25, i * 36 + turn + 6))}`).join(''),
    );
  }

  /** A daisy from the front: a ring of narrow petals about a round middle. */
  daisy(c: Pt, r: number, count = 13, turn = 0): void {
    const inner = r * 0.3;
    for (let i = 0; i < count; i++) {
      const a = turn + (i * 360) / count;
      this.petal(polar(c, inner, a), a, r - inner, LEAF.lance);
    }
    this.add('petal', ring(c, inner));
    this.add('fine', ring(c, inner * 0.45));
  }

  /** A small five-petalled flower (forget-me-not, blossom of a fruit tree). */
  floret(c: Pt, r: number, turn = 0): void {
    for (let i = 0; i < 5; i++) this.petal(polar(c, r * 0.2, turn + i * 72), turn + i * 72, r * 0.8, LEAF.round);
    this.add('fine', ring(c, r * 0.2));
  }

  /** A bell hanging from `at` along `deg` (90: straight down), `len` long: a bellflower, a lily of the valley. */
  bell(at: Pt, deg: number, len: number): void {
    const u = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const v = { x: -u.y, y: u.x };
    const w = (a: number, b: number) => p({ x: at.x + len * (a * u.x + b * v.x), y: at.y + len * (a * u.y + b * v.y) });
    // A rounded bell, its mouth flared in three points.
    this.add(
      'petal',
      `M${p(at)}C${w(0.02, 0.3)} ${w(0.5, 0.4)} ${w(1, 0.52)}Q${w(0.9, 0.26)} ${w(1.04, 0)}Q${w(0.9, -0.26)} ${w(1, -0.52)}C${w(0.5, -0.4)} ${w(0.02, -0.3)} ${p(at)}Z`,
    );
    this.add('fine', `M${w(0.5, 0)}L${w(1.12, 0)}M${w(0.2, 0.16)}Q${w(0.5, 0.22)} ${w(0.86, 0.3)}`);
  }

  /** A poppy from the side: a cup of two broad petals over its stalk at `at`, opening along `deg`. */
  cup(at: Pt, deg: number, len: number): void {
    const u = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const v = { x: -u.y, y: u.x };
    const w = (a: number, b: number) => p({ x: at.x + len * (a * u.x + b * v.x), y: at.y + len * (a * u.y + b * v.y) });
    this.add(
      'petal',
      `M${p(at)}C${w(0.1, 0.62)} ${w(0.86, 0.74)} ${w(0.96, 0.28)}Q${w(0.8, 0.12)} ${w(0.92, -0.06)}C${w(0.7, -0.5)} ${w(0.1, -0.5)} ${p(at)}Z`,
    );
    this.add('petal', `M${w(0.3, -0.36)}C${w(0.62, -0.7)} ${w(1.08, -0.58)} ${w(0.92, -0.06)}`);
    this.add('fine', `M${w(0.5, -0.08)}L${w(0.82, -0.04)}M${w(0.52, 0.08)}L${w(0.8, 0.14)}`);
  }

  /** A cornflower: a round head of bracts under a crown of ragged florets, along `deg`. */
  cornflower(at: Pt, deg: number, r: number): void {
    const head = polar(at, r * 0.55, deg);
    this.add('petal', oval(head, r * 0.55, r * 0.42, deg));
    this.add('fine', `M${p(polar(head, r * 0.4, deg + 140))}L${p(polar(head, r * 0.12, deg))}L${p(polar(head, r * 0.4, deg - 140))}`);
    for (let i = -3; i <= 3; i++) {
      const a = deg + i * 22;
      const base = polar(head, r * 0.42, a);
      const tip = polar(base, r * 0.85, a);
      this.add('petal', `M${p(base)}L${p(tip)}`);
      this.add('fine', `M${p(polar(tip, r * 0.22, a - 35))}L${p(tip)}L${p(polar(tip, r * 0.22, a + 35))}`);
    }
  }

  /** A head of tiny florets on their own stalks, like yarrow or elder, over `at`. */
  umbel(at: Pt, r: number, count = 9, deg = -90): void {
    for (let i = 0; i < count; i++) {
      const a = deg - 70 + (140 * i) / (count - 1);
      const tip = polar(at, r * (0.8 + 0.2 * Math.cos(rad((a - deg) * 1.2))), a);
      this.add('fine', `M${p(at)}L${p(tip)}`);
      this.add('petal', ring(tip, r * 0.13));
    }
  }

  /** Berries on short stalks from `at`, fanning about `deg`. */
  berries(at: Pt, deg: number, r: number, count = 3, reach = r * 2.2): void {
    for (let i = 0; i < count; i++) {
      const a = deg + (i - (count - 1) / 2) * 34;
      const c = polar(at, reach * (i % 2 ? 0.78 : 1), a);
      this.add('fine', `M${p(at)}L${p(polar(c, r, a + 180))}`);
      this.add('petal', ring(c, r));
      this.add('fine', `M${p(polar(c, r * 0.3, a - 60))}L${p(polar(c, r * 0.3, a + 120))}`);
    }
  }

  /** A closed bud on `at`, pointing `deg`, `len` long, held by two sepals. */
  bud(at: Pt, deg: number, len: number): void {
    this.petal(at, deg, len, { foot: [0.3, 0.42], tip: [0.78, 0.26] });
    this.add('fine', `M${p(polar(at, len * 0.5, deg))}Q${p(polar(at, len * 0.78, deg + 6))} ${p(polar(at, len * 0.94, deg))}`);
    this.leaf(at, deg - 32, len * 0.5, LEAF.narrow, 0.18, 0, false);
    this.leaf(at, deg + 32, len * 0.5, LEAF.narrow, -0.18, 0, false);
  }

  /** A rose hip on `at`, pointing `deg`: an oval fruit crowned with its dry sepals. */
  hip(at: Pt, deg: number, len: number): void {
    const c = polar(at, len * 0.5, deg);
    this.add('petal', oval(c, len * 0.5, len * 0.34, deg));
    const top = polar(at, len, deg);
    this.add('fine', [-40, -12, 14, 40].map((a) => `M${p(top)}L${p(polar(top, len * 0.3, deg + a))}`).join(''));
  }

  /** A blackberry: a cluster of drupelets on `at`. */
  bramble(at: Pt, deg: number, r: number): void {
    const c = polar(at, r, deg);
    const d = r * 0.36;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0.5, 0.86],
      [-0.5, 0.86],
      [0.5, -0.86],
      [-0.5, -0.86],
    ])
      this.add('petal', ring({ x: c.x + a * d * 1.7, y: c.y + b * d * 1.7 }, d));
  }

  /** An acorn hanging from `at` along `deg`: its cup and its nut. */
  acorn(at: Pt, deg: number, len: number): void {
    const cupC = polar(at, len * 0.32, deg);
    const u = deg;
    this.add('petal', `M${p(polar(cupC, len * 0.3, u - 90))}A${n(len * 0.3)},${n(len * 0.24)} ${n(u)} 0 1 ${p(polar(cupC, len * 0.3, u + 90))}Z`);
    this.add('petal', oval(polar(at, len * 0.62, deg), len * 0.36, len * 0.24, deg));
    this.add('fine', `M${p(at)}L${p(polar(cupC, len * 0.2, u + 180))}M${p(polar(cupC, len * 0.12, u - 120))}L${p(polar(cupC, len * 0.12, u + 120))}`);
  }

  /** An ear of grain on `at` along `deg`: grains by turns up its spine, an awn from each. */
  ear(at: Pt, deg: number, len: number): void {
    const tip = polar(at, len, deg);
    this.add('fine', `M${p(at)}L${p(tip)}`);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const base = polar(at, len * (0.12 + i * 0.15), deg);
      const a = deg + side * 26;
      this.petal(base, a, len * 0.24, LEAF.elliptic);
      const end = polar(base, len * 0.24, a);
      this.add('fine', `M${p(end)}L${p(polar(end, len * 0.36, deg + side * 12))}`);
    }
  }

  /** A grass blade or a bare stalk from `at`: one sweep of the pen, `len` long, leaning `lean` degrees off upright. */
  blade(at: Pt, len: number, lean: number, weight: Weight = 'shoot'): Pt {
    const mid = polar(at, len * 0.55, -90 + lean * 0.4);
    const tip = polar(at, len, -90 + lean);
    this.add(weight, `M${p(at)}Q${p(mid)} ${p(tip)}`);
    return tip;
  }

  /**
   * A fern frond up `c`: a bare stalk at its foot, then pinnae by pairs, longest a little above the bottom pair and
   * shorter to the tip, each leaning towards the tip. Pinnae plain, lobed, or divided into small round leaflets.
   */
  frond(c: Curve, longest: number, o: { pairs?: number; shape?: 'pinna' | 'lobed' | 'divided'; curl?: boolean } = {}): void {
    const count = o.pairs ?? 12;
    const from = 0.26;
    for (let i = 0; i < count; i++) {
      const t = from + ((0.99 - from) * i) / count;
      const at = c.at(t);
      const f = (t - from) / (1 - from);
      const len = longest * (f < 0.2 ? 0.72 + 1.4 * f : 1 - ((f - 0.2) / 0.8) ** 2 * 0.78);
      for (const side of [1, -1]) {
        const deg = at.deg + side * 66;
        if (o.shape === 'divided') {
          const tip = polar(at, len, deg - side * 6);
          this.add('fine', `M${p(at)}L${p(tip)}`);
          const leaflets = Math.max(1, Math.round(len / 7.5));
          for (let k = 0; k < leaflets; k++) {
            const q = polar(at, len * ((k + 0.6) / (leaflets + 0.4)), deg - side * 6);
            const size = Math.max(2.6, 5.4 * (1 - (k / leaflets) * 0.45));
            for (const s2 of [1, -1]) this.leaf(q, deg - side * 6 + s2 * 58, size, LEAF.ovate, 0, 0, false);
          }
          this.leaf(tip, deg - side * 6, 3, LEAF.ovate, 0, 0, false);
        } else if (o.shape === 'lobed') {
          const pts: Pt[] = [at];
          const lobes = Math.max(2, Math.round(len / 5));
          const along = (k: number, across: number) => polar(polar(at, len * (k / (lobes + 0.5)), deg), across, deg + 90);
          for (let k = 1; k <= lobes; k++) pts.push(along(k, len * 0.17 * (1 - (k / lobes) * 0.5)));
          pts.push(polar(at, len, deg));
          for (let k = lobes; k >= 1; k--) pts.push(along(k, -len * 0.17 * (1 - (k / lobes) * 0.5)));
          this.add('leaf', closed(pts));
        } else {
          this.leaf(at, deg, len, LEAF.pinna, -side * 0.16, 0, false);
        }
      }
    }
    const end = c.at(1);
    if (o.curl) this.curl(end, end.deg, longest * 0.32, 1);
    else this.leaf(end, end.deg, longest * 0.22, LEAF.pinna, 0, 0, false);
  }

  /** A curl (a fern's young tip, a tendril) from `at`, setting off along `deg`, turning `side` (1 clockwise). */
  curl(at: Pt, deg: number, r: number, side: 1 | -1, weight: Weight = 'shoot', turns = 1.4): void {
    const pts: Pt[] = [at];
    let a = deg;
    let q = at;
    const steps = Math.round(turns * 16);
    for (let i = 1; i <= steps; i++) {
      const step = ((2 * Math.PI * r) / 16) * (1 - (i / steps) * 0.8);
      a += side * 22.5;
      q = polar(q, step, a);
      pts.push(q);
    }
    this.add(weight, curve(pts).d);
  }

  /** A ribbon bow tied at `c`: two loops and two tails. */
  bow(c: Pt, r: number): void {
    this.add('leaf', closed([c, { x: c.x - r * 0.9, y: c.y - r * 0.55 }, { x: c.x - r * 1.05, y: c.y + r * 0.1 }]));
    this.add('leaf', closed([c, { x: c.x + r * 0.9, y: c.y - r * 0.55 }, { x: c.x + r * 1.05, y: c.y + r * 0.1 }]));
    this.add(
      'leaf',
      `M${p(c)}C${p({ x: c.x - r * 0.3, y: c.y + r * 0.5 })} ${p({ x: c.x - r * 0.5, y: c.y + r * 0.9 })} ${p({ x: c.x - r * 0.85, y: c.y + r * 1.2 })}`,
    );
    this.add(
      'leaf',
      `M${p(c)}C${p({ x: c.x + r * 0.3, y: c.y + r * 0.5 })} ${p({ x: c.x + r * 0.45, y: c.y + r * 0.95 })} ${p({ x: c.x + r * 0.75, y: c.y + r * 1.25 })}`,
    );
    this.add('petal', ring(c, r * 0.16));
  }

  /** The drawing: one path for each weight, heaviest first; `pen` times as heavy (for a drawing scaled down by as much). */
  svg(pen = 1): string {
    return (Object.keys(WEIGHTS) as Weight[])
      .filter((w) => this.lines[w].length)
      .map((w) => el('path', { d: this.lines[w].join(''), stroke: GREYS[w], 'stroke-width': n(WEIGHTS[w] * pen) }))
      .join('');
  }
}
