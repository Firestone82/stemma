import { DecorationInk, DecorationKind } from '../model/types';
import { el, n } from './svg';

/** How much heavier and darker each strength draws the ornaments than the motifs below (which are as strong as they go). */
export const INK: Readonly<Record<DecorationInk, { stroke: number; opacity: number }>> = {
  light: { stroke: 0.68, opacity: 0.7 },
  medium: { stroke: 0.84, opacity: 0.85 },
  strong: { stroke: 1, opacity: 1 },
};

/**
 * A drawing a page can be decorated with, in its own units: how big it is, and the side of it that grows out of
 * the border (its stems start right on that edge of the box), if any.
 */
export interface Motif {
  w: number;
  h: number;
  /** Drawn as it is (not mirrored), the side it grows from. */
  root: 'left' | 'bottom' | 'top' | null;
  opacity: number;
  /**
   * Whether it can be drawn wider without growing taller (a meadow gets more flowers, a garland more swags): the
   * width it is drawn at, in its own units, is then handed to `draw`.
   */
  stretches?: boolean;
  draw(width?: number): string;
}

/** A branch growing in from a side of the page, up and over. */
const bough: Motif = {
  w: 136,
  h: 224,
  root: 'left',
  opacity: 0.62,
  draw: () =>
    el('path', {
      d:
        'M0,221C11,194 9,165 30,135C49,106 79,73 98,55C108,45 115,31 117,16' +
        'M31,133C51,116 70,120 90,112Q111,103 129,87M55,101C64,84 65,63 58,47Q53,38 47,32',
      'stroke-width': 3.24,
    }) +
    el('path', {
      d:
        'M0,188Q10,164 24,153Q37,143 55,140M63,77Q69,50 82,39M73,114Q84,103 90,91' +
        'M99,106Q117,107 132,98M87,65Q101,64 112,56M108,44Q109,32 105,24M32,133Q34,117 28,107',
      'stroke-width': 1.91,
    }) +
    el('path', {
      d:
        'M47,32Q38,27 39,18Q48,22 47,32ZM82,39Q81,27 91,23Q94,32 82,39ZM117,16Q115,7 124,4Q127,13 117,16Z' +
        'M129,87Q124,79 132,73Q136,81 129,87ZM90,91Q87,82 96,78Q98,87 90,91ZM55,140Q58,131 68,133Q64,141 55,140Z',
      'stroke-width': 1.62,
      opacity: 0.74,
    }),
};

/** A long branch lying along the foot of the page, rising towards its far end. */
const trail: Motif = {
  w: 274,
  h: 66,
  root: 'bottom',
  opacity: 0.62,
  draw: () =>
    el('path', {
      d: 'M0,66C40,58 83,63 131,46C169,33 212,37 264,13M63,59Q87,49 103,35M117,50Q145,53 164,44M149,41Q172,33 185,19M211,30Q229,33 242,27',
      'stroke-width': 2.2,
    }) +
    el('path', {
      d: 'M103,35Q103,26 111,23Q113,31 103,35ZM185,19Q185,11 194,8Q195,17 185,19ZM264,13Q264,5 272,3Q273,11 264,13Z',
      'stroke-width': 1.62,
      opacity: 0.74,
    }),
};

/** A leaf from `x,y`, pointing `deg` (0 to the right, clockwise), `len` long, with its midrib. */
function leaf(x: number, y: number, deg: number, len: number): string {
  const a = (deg * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const w = len * 0.36;
  const tip = { x: x + ux * len, y: y + uy * len };
  const mid = { x: x + ux * len * 0.5, y: y + uy * len * 0.5 };
  const c1 = { x: mid.x - uy * w, y: mid.y + ux * w };
  const c2 = { x: mid.x + uy * w, y: mid.y - ux * w };
  const p = (q: { x: number; y: number }) => `${n(q.x)},${n(q.y)}`;
  return `M${p({ x, y })}Q${p(c1)} ${p(tip)}Q${p(c2)} ${p({ x, y })}ZM${p({ x, y })}L${p({ x: x + ux * len * 0.78, y: y + uy * len * 0.78 })}`;
}

/** A berry on a short stalk from `x,y`. */
function berry(x: number, y: number, dx: number, dy: number, r: number): string {
  return (
    el('path', { d: `M${n(x)},${n(y)}L${n(x + dx)},${n(y + dy)}`, 'stroke-width': 1.44 }) +
    el('circle', { cx: n(x + dx), cy: n(y + dy), r: n(r), 'stroke-width': 1.62 })
  );
}

/** A sprig with leaves and berries growing up from a tuft of grass at the foot of the page, leaning to the left. */
const sprig: Motif = {
  w: 160,
  h: 180,
  root: 'bottom',
  opacity: 0.65,
  draw: () =>
    // Three stems from the one root, the tallest arching over to the left.
    el('path', {
      d: 'M112,180C110,150 100,118 80,92C62,68 44,48 24,30M112,180C118,156 130,134 148,114M112,180C98,166 76,160 50,163',
      'stroke-width': 3.06,
    }) +
    // Grass at the root, standing on the border.
    el('path', {
      d: 'M100,180Q102,172 97,163M106,180Q108,169 104,158M120,180Q121,171 127,164M127,180Q131,174 136,171M92,180Q92,176 87,173',
      'stroke-width': 1.8,
    }) +
    el('path', {
      d: [
        leaf(107, 146, -158, 24),
        leaf(99, 124, -28, 23),
        leaf(87, 101, -168, 22),
        leaf(73, 81, -38, 20),
        leaf(57, 63, -172, 18),
        leaf(42, 47, -50, 16),
        leaf(121, 152, -12, 19),
        leaf(134, 131, -112, 17),
        leaf(84, 163, -118, 16),
        leaf(66, 161, -64, 14),
        leaf(50, 163, 180, 15),
      ].join(''),
      'stroke-width': 1.71,
    }) +
    `<g opacity="0.85">` +
    berry(24, 30, -5, -7, 3.6) +
    berry(24, 30, 4, -9, 3.2) +
    berry(24, 30, -9, 2, 3) +
    berry(148, 114, 3, -8, 3.2) +
    berry(148, 114, 8, -2, 2.8) +
    `</g>`,
};

interface P {
  x: number;
  y: number;
}

/** A point on a cubic Bézier curve, and which way the curve runs there (in degrees). */
function onCubic(a: P, b: P, c: P, d: P, t: number): P & { deg: number } {
  const u = 1 - t;
  const x = u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x;
  const y = u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y;
  const dx = 3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x);
  const dy = 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y);
  return { x, y, deg: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const cubicPath = (a: P, b: P, c: P, d: P) => `M${n(a.x)},${n(a.y)}C${n(b.x)},${n(b.y)} ${n(c.x)},${n(c.y)} ${n(d.x)},${n(d.y)}`;

/**
 * Leaves along a cubic stem at `ts`: on both sides (`pairs`) or turn about, each pointing `spread` degrees off the
 * way the stem runs, `len(t)` long.
 */
function leavesAlong(curve: [P, P, P, P], ts: readonly number[], len: (t: number) => number, spread: number, pairs: boolean): string {
  return ts
    .map((t, i) => {
      const at = onCubic(...curve, t);
      const sides = pairs ? [1, -1] : [i % 2 ? -1 : 1];
      return sides.map((side) => leaf(at.x, at.y, at.deg + side * spread, len(t))).join('');
    })
    .join('');
}

/** A small spray of leaves on a curved stem, a few berries at its foot, growing in from a side of the page. */
const spray: Motif = {
  w: 112,
  h: 72,
  root: 'left',
  opacity: 0.55,
  draw: () => {
    const stem: [P, P, P, P] = [
      { x: 0, y: 66 },
      { x: 34, y: 62 },
      { x: 72, y: 44 },
      { x: 104, y: 12 },
    ];
    return (
      el('path', { d: cubicPath(...stem), 'stroke-width': 2.6 }) +
      el('path', { d: leavesAlong(stem, [0.3, 0.48, 0.64, 0.8, 0.93], (t) => 20 - t * 9, 48, false) + leaf(104, 12, -48, 12), 'stroke-width': 1.6 }) +
      `<g opacity="0.85">` +
      berry(16, 64, -4, -10, 3.2) +
      berry(16, 64, 4, -11, 2.8) +
      `</g>`
    );
  },
};

/** A fern frond rising from the foot of the page, its tip curling over to the left. */
const fern: Motif = {
  w: 96,
  h: 190,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const rachis: [P, P, P, P] = [
      { x: 64, y: 190 },
      { x: 70, y: 130 },
      { x: 62, y: 60 },
      { x: 22, y: 14 },
    ];
    const ts = [0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.91];
    return (
      el('path', { d: cubicPath(...rachis) + 'M22,14Q14,8 18,3Q24,1 23,8', 'stroke-width': 2.8 }) +
      el('path', { d: leavesAlong(rachis, ts, (t) => 30 * (1.08 - t), 62, true), 'stroke-width': 1.5 }) +
      // Grass at the root, standing on the border.
      el('path', { d: 'M56,190Q57,182 52,175M72,190Q73,181 79,175', 'stroke-width': 1.7 })
    );
  },
};

/** One swag of a garland, from `x0` to `x1` along the top, dipping `dip` low, berries at its lowest point. */
function swag(x0: number, x1: number, dip: number): { stem: string; leaves: string; berries: string } {
  const w = x1 - x0;
  const mid = x0 + w / 2;
  const left: [P, P, P, P] = [
    { x: x0, y: 0 },
    { x: x0 + w * 0.04, y: dip * 0.55 },
    { x: x0 + w * 0.26, y: dip },
    { x: mid, y: dip },
  ];
  const right: [P, P, P, P] = [
    { x: mid, y: dip },
    { x: x1 - w * 0.26, y: dip },
    { x: x1 - w * 0.04, y: dip * 0.55 },
    { x: x1, y: 0 },
  ];
  const ts = [0.24, 0.46, 0.68, 0.88];
  return {
    stem: cubicPath(...left) + cubicPath(...right).replace(/^M[^C]+/, ''),
    leaves:
      leavesAlong(left, ts, () => 17, 55, false) +
      leavesAlong(
        right,
        ts.map((t) => 1 - t),
        () => 17,
        -55,
        false,
      ),
    berries: berry(mid, dip, -6, 11, 3.2) + berry(mid, dip, 2, 14, 3) + berry(mid, dip, 9, 9, 2.8),
  };
}

/** A garland hanging from the top of the page in swags; drawn wider, it has more of them. */
const garland: Motif = {
  w: 240,
  h: 96,
  root: 'top',
  opacity: 0.6,
  stretches: true,
  draw: (width = 240) => {
    const count = Math.max(1, Math.round(width / 220));
    const each = width / count;
    const parts = Array.from({ length: count }, (_, i) => swag(i * each + 6, (i + 1) * each - 6, 66));
    return (
      el('path', { d: parts.map((p) => p.stem).join(''), 'stroke-width': 2.7 }) +
      el('path', { d: parts.map((p) => p.leaves).join(''), 'stroke-width': 1.55 }) +
      `<g opacity="0.85">${parts.map((p) => p.berries).join('')}</g>`
    );
  },
};

/** Two laurel branches meeting at their foot, standing on the foot of the page like a half wreath. */
const laurel: Motif = {
  w: 140,
  h: 112,
  root: 'bottom',
  opacity: 0.58,
  draw: () => {
    const branch = (sign: 1 | -1): [P, P, P, P] => [
      { x: 70 - sign * 4, y: 108 },
      { x: 70 - sign * 44, y: 106 },
      { x: 70 - sign * 64, y: 66 },
      { x: 70 - sign * 50, y: 12 },
    ];
    const ts = [0.2, 0.34, 0.48, 0.62, 0.76, 0.9];
    return (
      el('path', { d: cubicPath(...branch(1)) + cubicPath(...branch(-1)) + 'M66,104L74,112M74,104L66,112', 'stroke-width': 2.4 }) +
      el('path', { d: leavesAlong(branch(1), ts, () => 17, 38, true) + leavesAlong(branch(-1), ts, () => 17, 38, true), 'stroke-width': 1.5 }) +
      `<g opacity="0.85">` +
      berry(70, 104, -3, -9, 3) +
      berry(70, 104, 4, -8, 2.8) +
      `</g>`
    );
  },
};

/** A small five-petalled flower with its middle. */
function flower(x: number, y: number, r: number): string {
  return (
    [0, 72, 144, 216, 288].map((deg) => leaf(x, y, deg - 90, r)).join('') + `M${n(x + 2)},${n(y)}A2,2 0 1 0 ${n(x - 2)},${n(y)}A2,2 0 1 0 ${n(x + 2)},${n(y)}`
  );
}

/** Flowers drawn finer than leaves: their petals are small, and at a leaf's weight they come out heavy. */
function blooming(d: string): string {
  return d ? el('path', { d, 'stroke-width': 0.9 }) : '';
}

/** The same "random" number for the same seed, so a drawing comes out the same every time. */
const wobble = (seed: number) => {
  const v = Math.sin(seed * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/** A strip of meadow along the foot of the page: grass, and small flowers on their stalks; drawn wider, it has more. */
const meadow: Motif = {
  w: 200,
  h: 92,
  root: 'bottom',
  opacity: 0.6,
  stretches: true,
  draw: (width = 200) => {
    const count = Math.max(1, Math.round(width / 66));
    const step = width / count;
    let stalks = '';
    let heads = '';
    let blooms = '';
    for (let i = 0; i < count; i++) {
      const x = step * (i + 0.5) + (wobble(i + 1) - 0.5) * step * 0.3;
      const top = 18 + wobble(i + 7) * 30;
      const lean = (wobble(i + 3) - 0.5) * 12;
      stalks += `M${n(x)},92C${n(x)},${n(72)} ${n(x - lean)},${n(top + 24)} ${n(x + lean * 0.4)},${n(top)}`;
      blooms += flower(x + lean * 0.4, top, 10 + wobble(i + 5) * 3);
      heads += leaf(x - lean * 0.2, top + 34, i % 2 ? -30 : -150, 14);
    }
    // Tufts of grass between the stalks.
    const tufts = Math.max(2, Math.round(width / 24));
    for (let i = 0; i < tufts; i++) {
      const x = (width / tufts) * (i + 0.5);
      const side = i % 2 ? 1 : -1;
      stalks += `M${n(x)},92Q${n(x + side * 3)},80 ${n(x + side * 8)},${n(70 + wobble(i + 11) * 8)}`;
    }
    return el('path', { d: stalks, 'stroke-width': 2.2 }) + el('path', { d: heads, 'stroke-width': 1.5 }) + blooming(blooms);
  },
};

/** A leafy vine running along the foot of the page in a gentle wave, berries here and there; drawn wider, it runs on. */
const vine: Motif = {
  w: 240,
  h: 60,
  root: 'bottom',
  opacity: 0.6,
  stretches: true,
  draw: (width = 240) => {
    const waves = Math.max(1, Math.round(width / 120));
    const each = width / waves;
    let stem = '';
    let leaves = '';
    let berries = '';
    for (let i = 0; i < waves; i++) {
      const x0 = i * each;
      const up = i % 2 === 0;
      const curve: [P, P, P, P] = [
        { x: x0, y: i === 0 ? 60 : 46 },
        { x: x0 + each * 0.3, y: up ? 10 : 62 },
        { x: x0 + each * 0.7, y: up ? 10 : 62 },
        { x: x0 + each, y: 46 },
      ];
      stem += i === 0 ? cubicPath(...curve) : cubicPath(...curve).replace(/^M[^C]+/, '');
      leaves += leavesAlong(curve, [0.2, 0.42, 0.64, 0.86], () => 15, 52, false);
      if (i % 2 === 1) berries += berry(x0 + each / 2, 58, 3, -10, 2.8) + berry(x0 + each / 2, 58, -5, -9, 2.6);
    }
    return el('path', { d: stem, 'stroke-width': 2.4 }) + el('path', { d: leaves, 'stroke-width': 1.5 }) + `<g opacity="0.85">${berries}</g>`;
  },
};

/** A short tendril curling in from a side of the page, with a few leaves. */
const tendril: Motif = {
  w: 120,
  h: 90,
  root: 'left',
  opacity: 0.58,
  draw: () => {
    const stem: [P, P, P, P] = [
      { x: 0, y: 70 },
      { x: 40, y: 72 },
      { x: 76, y: 50 },
      { x: 88, y: 26 },
    ];
    return (
      el('path', { d: cubicPath(...stem) + 'M88,26C94,10 112,12 112,26C112,38 98,40 96,30C95,24 102,22 104,27', 'stroke-width': 2.3 }) +
      el('path', { d: leavesAlong(stem, [0.25, 0.45, 0.65, 0.82], (t) => 19 - t * 6, 50, false), 'stroke-width': 1.5 })
    );
  },
};

/** A single flower on a tall stalk with two leaves, standing on the foot of the page: to go beside a meadow or a fern. */
const bud: Motif = {
  w: 50,
  h: 130,
  root: 'bottom',
  opacity: 0.6,
  draw: () =>
    el('path', { d: 'M25,130C25,100 20,64 26,26M18,130Q15,120 9,114M32,130Q35,121 41,117', 'stroke-width': 2.2 }) +
    el('path', { d: leaf(24, 92, -150, 18) + leaf(23, 70, -30, 16), 'stroke-width': 1.5 }) +
    blooming(flower(26, 22, 13)),
};

/** A weeping branch hanging down from the top of the page, its leaves trailing. */
const willow: Motif = {
  w: 150,
  h: 170,
  root: 'top',
  opacity: 0.58,
  draw: () => {
    const strands: [P, P, P, P][] = [
      [
        { x: 40, y: 0 },
        { x: 60, y: 30 },
        { x: 60, y: 90 },
        { x: 46, y: 160 },
      ],
      [
        { x: 40, y: 0 },
        { x: 80, y: 20 },
        { x: 104, y: 70 },
        { x: 100, y: 130 },
      ],
      [
        { x: 40, y: 0 },
        { x: 100, y: 10 },
        { x: 136, y: 40 },
        { x: 140, y: 88 },
      ],
    ];
    const ts = [0.25, 0.4, 0.55, 0.7, 0.85, 0.97];
    return (
      el('path', { d: strands.map((c) => cubicPath(...c)).join(''), 'stroke-width': 2.2 }) +
      el('path', { d: strands.map((c) => leavesAlong(c, ts, () => 14, 28, true)).join(''), 'stroke-width': 1.4 })
    );
  },
};

// Variants: the same drawings drawn another way, in the same fine-leaf style, to be combined on one page.

type Curve = [P, P, P, P];
const c4 = (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number): Curve => [
  { x: a, y: b },
  { x: c, y: d },
  { x: e, y: f },
  { x: g, y: h },
];
/** Stems, their leaves and what grows at their ends (berries, flowers), drawn as the motifs above draw them. */
function plant(
  stems: { curve: Curve; ts: number[]; len: (t: number) => number; spread: number; pairs?: boolean }[],
  extra = '',
  width = 2.6,
  ends = '',
): string {
  return (
    el('path', { d: stems.map((s) => cubicPath(...s.curve)).join('') + extra, 'stroke-width': width }) +
    el('path', { d: stems.map((s) => leavesAlong(s.curve, s.ts, s.len, s.spread, !!s.pairs)).join(''), 'stroke-width': 1.55 }) +
    (ends ? `<g opacity="0.85">${ends}</g>` : '')
  );
}
const cluster = (x: number, y: number, up = true) => berry(x, y, -5, up ? -8 : 8, 3.2) + berry(x, y, 4, up ? -9 : 9, 3) + berry(x, y, 8, up ? -2 : 3, 2.7);
const blossom = (x: number, y: number, r: number) => blooming(flower(x, y, r));
/** A closed bud: two leaves wrapped about each other at the top of a stalk. */
const closedBud = (x: number, y: number, len: number) => leaf(x, y, -100, len) + leaf(x, y, -80, len * 0.92);

const boughBerries: Motif = {
  w: 130,
  h: 170,
  root: 'left',
  opacity: 0.6,
  draw: () => {
    const main = c4(0, 168, 30, 122, 70, 70, 118, 22);
    const side = c4(40, 112, 62, 100, 92, 98, 124, 80);
    return plant(
      [
        { curve: main, ts: [0.18, 0.32, 0.46, 0.6, 0.74, 0.88], len: (t) => 24 - t * 10, spread: 50 },
        { curve: side, ts: [0.3, 0.55, 0.8], len: () => 16, spread: 48 },
      ],
      '',
      3,
      cluster(118, 22) + cluster(124, 80),
    );
  },
};

const boughFlowers: Motif = {
  w: 124,
  h: 200,
  root: 'left',
  opacity: 0.6,
  draw: () => {
    const main = c4(0, 198, 22, 142, 40, 84, 70, 30);
    const side = c4(20, 140, 46, 130, 78, 124, 106, 104);
    return (
      plant(
        [
          { curve: main, ts: [0.16, 0.3, 0.44, 0.58, 0.72, 0.84], len: (t) => 24 - t * 9, spread: 46 },
          { curve: side, ts: [0.3, 0.55, 0.78], len: () => 16, spread: 50 },
        ],
        '',
        3,
      ) +
      blossom(72, 22, 13) +
      blossom(110, 98, 11)
    );
  },
};

const trailBerries: Motif = {
  w: 262,
  h: 56,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const stem = c4(0, 56, 40, 38, 150, 34, 256, 16);
    return plant(
      [{ curve: stem, ts: [0.24, 0.34, 0.44, 0.54, 0.64, 0.74, 0.84, 0.94], len: () => 15, spread: 46, pairs: true }],
      '',
      2.2,
      cluster(256, 16) + cluster(130, 46) + cluster(200, 34),
    );
  },
};

const trailFlowers: Motif = {
  w: 240,
  h: 76,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const stem = c4(0, 76, 40, 58, 150, 56, 228, 26);
    const side = c4(100, 55.5, 112, 46, 128, 38, 152, 32);
    return (
      plant(
        [
          { curve: stem, ts: [0.25, 0.4, 0.55, 0.7, 0.84], len: () => 16, spread: 50 },
          { curve: side, ts: [0.5], len: () => 13, spread: 50 },
        ],
        '',
        2.2,
      ) +
      blossom(230, 18, 11) +
      blossom(156, 26, 9)
    );
  },
};

const sprigTall: Motif = {
  w: 110,
  h: 172,
  root: 'bottom',
  opacity: 0.62,
  draw: () => {
    const stem = c4(30, 172, 32, 120, 54, 70, 92, 26);
    return plant(
      [{ curve: stem, ts: [0.16, 0.3, 0.44, 0.58, 0.72, 0.86], len: (t) => 22 - t * 8, spread: 52 }],
      'M24,172Q22,164 16,158M36,172Q39,165 45,161',
      2.8,
      cluster(92, 26),
    );
  },
};

const sprigTwin: Motif = {
  w: 124,
  h: 142,
  root: 'bottom',
  opacity: 0.62,
  draw: () => {
    const a = c4(62, 142, 58, 104, 42, 72, 20, 42);
    const b = c4(62, 142, 68, 110, 86, 86, 106, 66);
    return plant(
      [
        { curve: a, ts: [0.25, 0.45, 0.65, 0.85], len: (t) => 19 - t * 6, spread: 50 },
        { curve: b, ts: [0.3, 0.55, 0.8], len: (t) => 17 - t * 5, spread: 50 },
      ],
      'M54,142Q52,134 46,129M70,142Q73,135 79,131',
      2.7,
      cluster(20, 42) + cluster(106, 66),
    );
  },
};

const fernUpright: Motif = {
  w: 72,
  h: 200,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const rachis = c4(36, 200, 38, 140, 37, 70, 35, 8);
    return plant(
      [{ curve: rachis, ts: [0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9], len: (t) => 30 * (1.08 - t), spread: 64, pairs: true }],
      'M28,200Q27,192 22,186M44,200Q46,192 51,187',
      2.6,
    );
  },
};

const fernPair: Motif = {
  w: 124,
  h: 172,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const a = c4(54, 172, 46, 112, 30, 62, 8, 22);
    const b = c4(64, 172, 72, 124, 92, 84, 116, 54);
    const ts = [0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82, 0.9];
    return plant(
      [
        { curve: a, ts, len: (t) => 24 * (1.08 - t), spread: 62, pairs: true },
        { curve: b, ts: ts.slice(1), len: (t) => 20 * (1.08 - t), spread: 62, pairs: true },
      ],
      'M48,172Q46,165 41,160M70,172Q72,165 78,161',
      2.5,
    );
  },
};

/** A meadow drawn another way: `grass` tall stalks with seed heads; otherwise fewer, bigger flowers between closed buds. */
function meadowOf(style: 'grass' | 'buds'): Motif {
  return {
    w: 200,
    h: 92,
    root: 'bottom',
    opacity: 0.6,
    stretches: true,
    draw: (width = 200) => {
      let stalks = '';
      let heads = '';
      let blooms = '';
      if (style === 'grass') {
        const count = Math.max(2, Math.round(width / 34));
        const step = width / count;
        for (let i = 0; i < count; i++) {
          const x = step * (i + 0.5) + (wobble(i + 21) - 0.5) * step * 0.4;
          const top = 10 + wobble(i + 23) * 34;
          const lean = (wobble(i + 25) - 0.5) * 16;
          const tip = { x: x + lean, y: top };
          stalks += `M${n(x)},92Q${n(x)},${n(top + 30)} ${n(tip.x)},${n(tip.y)}`;
          // An ear of grass: small leaves up the last part of the stalk.
          for (let k = 0; k < 3; k++) heads += leaf(tip.x - lean * 0.12 * k, tip.y + 5 + k * 6, k % 2 ? -60 : -120, 8);
        }
      } else {
        const count = Math.max(1, Math.round(width / 90));
        const step = width / count;
        for (let i = 0; i < count; i++) {
          const x = step * (i + 0.5);
          const top = 14 + wobble(i + 31) * 14;
          stalks += `M${n(x)},92C${n(x)},70 ${n(x - 4)},40 ${n(x)},${n(top)}`;
          blooms += flower(x, top, 14);
          heads += leaf(x, top + 46, -150, 16) + leaf(x, top + 36, -30, 14);
          for (const side of [-1, 1]) {
            const bx = x + side * step * 0.3;
            const bt = 40 + wobble(i * 2 + side + 37) * 18;
            stalks += `M${n(bx)},92Q${n(bx - side * 2)},${n(bt + 24)} ${n(bx)},${n(bt)}`;
            heads += closedBud(bx, bt + 2, 13);
          }
        }
        const tufts = Math.max(2, Math.round(width / 30));
        for (let i = 0; i < tufts; i++) {
          const x = (width / tufts) * (i + 0.5);
          const side = i % 2 ? 1 : -1;
          stalks += `M${n(x)},92Q${n(x + side * 3)},82 ${n(x + side * 7)},${n(74 + wobble(i + 41) * 6)}`;
        }
      }
      return el('path', { d: stalks, 'stroke-width': 2 }) + el('path', { d: heads, 'stroke-width': 1.5 }) + blooming(blooms);
    },
  };
}

/** A vine drawn another way: with small flowers along its wave, or low and straight with paired leaves. */
function vineOf(style: 'flowers' | 'straight'): Motif {
  const h = style === 'flowers' ? 64 : 40;
  return {
    w: 240,
    h,
    root: 'bottom',
    opacity: 0.6,
    stretches: true,
    draw: (width = 240) => {
      if (style === 'straight') {
        const curve = c4(0, 40, 20, 24, width * 0.5, 26, width, 22);
        const count = Math.max(4, Math.round(width / 26));
        const ts = Array.from({ length: count }, (_, i) => 0.08 + (i + 0.5) * (0.92 / count));
        return plant([{ curve, ts, len: () => 14, spread: 50, pairs: true }], '', 2.2, berry(width - 2, 24, 2, -9, 2.8) + berry(width - 2, 24, -6, -7, 2.6));
      }
      const waves = Math.max(1, Math.round(width / 120));
      const each = width / waves;
      let stem = '';
      let leaves = '';
      let flowers = '';
      for (let i = 0; i < waves; i++) {
        const x0 = i * each;
        const up = i % 2 === 0;
        const curve = c4(x0, i === 0 ? 64 : 52, x0 + each * 0.3, up ? 22 : 66, x0 + each * 0.7, up ? 22 : 66, x0 + each, 52);
        stem += i === 0 ? cubicPath(...curve) : cubicPath(...curve).replace(/^M[^C]+/, '');
        leaves += leavesAlong(curve, [0.22, 0.48, 0.74], () => 14, 54, false);
        if (up) flowers += flower(x0 + each / 2, 12, 9);
      }
      return el('path', { d: stem, 'stroke-width': 2.3 }) + el('path', { d: leaves, 'stroke-width': 1.5 }) + blooming(flowers);
    },
  };
}

const budPair: Motif = {
  w: 74,
  h: 132,
  root: 'bottom',
  opacity: 0.6,
  draw: () =>
    el('path', { d: 'M34,132C34,100 26,66 22,26M38,132C40,110 48,86 54,58M28,132Q24,123 18,118M44,132Q47,124 53,121', 'stroke-width': 2.2 }) +
    el('path', { d: leaf(32, 100, -150, 16) + leaf(44, 96, -30, 14), 'stroke-width': 1.5 }) +
    blooming(flower(22, 22, 12) + flower(54, 52, 10)),
};

const budClosed: Motif = {
  w: 46,
  h: 124,
  root: 'bottom',
  opacity: 0.6,
  draw: () =>
    el('path', { d: 'M23,124C23,96 20,62 23,34M16,124Q13,115 8,110M30,124Q33,116 38,113', 'stroke-width': 2.2 }) +
    el('path', { d: closedBud(23, 36, 22) + leaf(22, 92, -150, 17) + leaf(22, 72, -30, 15), 'stroke-width': 1.5 }),
};

/** A garland drawn another way: with a flower where each swag hangs lowest, or in shallow swags of paired leaves. */
function garlandOf(style: 'flowers' | 'shallow'): Motif {
  const dip = style === 'flowers' ? 62 : 40;
  const h = style === 'flowers' ? 94 : 62;
  return {
    w: 240,
    h,
    root: 'top',
    opacity: 0.6,
    stretches: true,
    draw: (width = 240) => {
      const count = Math.max(1, Math.round(width / (style === 'flowers' ? 220 : 160)));
      const each = width / count;
      const parts = Array.from({ length: count }, (_, i) => swag(i * each + 6, (i + 1) * each - 6, dip));
      if (style === 'flowers') {
        const flowers = Array.from({ length: count }, (_, i) => flower(i * each + each / 2, dip + 14, 12)).join('');
        return (
          el('path', { d: parts.map((p) => p.stem).join(''), 'stroke-width': 2.6 }) +
          el('path', { d: parts.map((p) => p.leaves).join(''), 'stroke-width': 1.5 }) +
          blooming(flowers)
        );
      }
      const ends = Array.from({ length: count }, (_, i) => berry(i * each + each / 2, dip, 0, 10, 3)).join('');
      return (
        el('path', { d: parts.map((p) => p.stem).join(''), 'stroke-width': 2.3 }) +
        el('path', { d: parts.map((p) => p.leaves).join(''), 'stroke-width': 1.4 }) +
        `<g opacity="0.85">${ends}</g>`
      );
    },
  };
}

const willowShort: Motif = {
  w: 112,
  h: 132,
  root: 'top',
  opacity: 0.58,
  draw: () => {
    const ts = [0.25, 0.42, 0.59, 0.76, 0.93];
    return plant(
      [
        { curve: c4(30, 0, 50, 26, 54, 70, 44, 126), ts, len: () => 13, spread: 28, pairs: true },
        { curve: c4(30, 0, 70, 14, 96, 50, 100, 98), ts, len: () => 13, spread: 28, pairs: true },
      ],
      '',
      2.2,
    );
  },
};

const willowMiddle: Motif = {
  w: 164,
  h: 150,
  root: 'top',
  opacity: 0.58,
  draw: () => {
    const ts = [0.28, 0.44, 0.6, 0.76, 0.92];
    return plant(
      [
        { curve: c4(82, 0, 60, 20, 30, 50, 22, 110), ts, len: () => 13, spread: 28, pairs: true },
        { curve: c4(82, 0, 78, 40, 82, 90, 80, 146), ts, len: () => 13, spread: 28, pairs: true },
        { curve: c4(82, 0, 104, 20, 134, 50, 142, 110), ts, len: () => 13, spread: 28, pairs: true },
      ],
      '',
      2.2,
    );
  },
};

const laurelBranch: Motif = {
  w: 100,
  h: 124,
  root: 'bottom',
  opacity: 0.58,
  draw: () => {
    const branch = c4(20, 124, 24, 80, 50, 40, 92, 16);
    return plant(
      [{ curve: branch, ts: [0.16, 0.3, 0.44, 0.58, 0.72, 0.86], len: () => 17, spread: 38, pairs: true }],
      'M14,124Q12,117 7,112M26,124Q29,118 34,115',
      2.4,
      cluster(92, 16),
    );
  },
};

const laurelWide: Motif = {
  w: 176,
  h: 96,
  root: 'bottom',
  opacity: 0.58,
  draw: () => {
    const branch = (sign: 1 | -1): Curve => c4(88 - sign * 6, 92, 88 - sign * 50, 92, 88 - sign * 80, 64, 88 - sign * 84, 18);
    const ts = [0.2, 0.34, 0.48, 0.62, 0.76, 0.9];
    return (
      plant(
        [
          { curve: branch(1), ts, len: () => 16, spread: 38, pairs: true },
          { curve: branch(-1), ts, len: () => 16, spread: 38, pairs: true },
        ],
        '',
        2.3,
      ) + blossom(88, 80, 12)
    );
  },
};

const tendrilLong: Motif = {
  w: 154,
  h: 84,
  root: 'left',
  opacity: 0.58,
  draw: () => {
    const stem = c4(0, 30, 44, 24, 92, 34, 122, 52);
    return plant(
      [{ curve: stem, ts: [0.2, 0.36, 0.52, 0.68, 0.84], len: (t) => 18 - t * 5, spread: 50 }],
      'M122,52C140,64 150,80 138,82C126,84 124,70 132,68C137,67 139,71 137,74',
      2.3,
    );
  },
};

const tendrilBerries: Motif = {
  w: 112,
  h: 84,
  root: 'left',
  opacity: 0.58,
  draw: () => {
    const stem = c4(0, 64, 36, 66, 66, 48, 80, 26);
    return plant(
      [{ curve: stem, ts: [0.25, 0.48, 0.7], len: (t) => 18 - t * 5, spread: 50 }],
      'M80,26C86,10 104,12 104,26C104,36 92,38 90,30',
      2.3,
      cluster(44, 60),
    );
  },
};

const sprayUp: Motif = {
  w: 80,
  h: 96,
  root: 'left',
  opacity: 0.55,
  draw: () => {
    const stem = c4(0, 92, 30, 86, 52, 56, 60, 8);
    return plant([{ curve: stem, ts: [0.3, 0.46, 0.62, 0.78, 0.92], len: (t) => 19 - t * 8, spread: 48 }], '', 2.5, cluster(18, 88));
  },
};

const sprayDown: Motif = {
  w: 112,
  h: 76,
  root: 'left',
  opacity: 0.55,
  draw: () => {
    const stem = c4(0, 8, 36, 10, 74, 26, 104, 62);
    return plant([{ curve: stem, ts: [0.28, 0.46, 0.62, 0.78, 0.92], len: (t) => 19 - t * 8, spread: 48 }], '', 2.5, cluster(104, 62, false));
  },
};

// More drawings growing in from a side of the page, each in three variants.

/** A rose: an open flower of two rings of petals. */
const rose = (x: number, y: number, r: number) => flower(x, y, r) + flower(x, y, r * 0.55);

/** Climbing ivy, up along a side of the page: one long stem, two stems, or a short one with berries at its tip. */
function ivyOf(v: 0 | 1 | 2): Motif {
  const h = v === 2 ? 170 : 230;
  const stems: Curve[] =
    v === 0
      ? [c4(0, 226, 34, 176, 8, 104, 42, 14)]
      : v === 1
        ? [c4(0, 226, 30, 170, 12, 120, 30, 50), c4(0, 182, 30, 156, 52, 122, 64, 84)]
        : [c4(0, 166, 30, 130, 10, 80, 36, 22)];
  return {
    w: v === 1 ? 80 : 70,
    h,
    root: 'left',
    opacity: 0.6,
    draw: () =>
      plant(
        stems.map((curve, i) => ({
          curve,
          ts: i ? [0.3, 0.5, 0.7, 0.88] : [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.95],
          len: (t: number) => 19 - t * 6,
          spread: 62,
        })),
        '',
        2.4,
        v === 2 ? cluster(36, 22) : '',
      ),
  };
}

/** A rose growing in from a side: one rose with a bud, two roses, or rosebuds only. */
function roseOf(v: 0 | 1 | 2): Motif {
  const stem = c4(0, 104, 40, 100, 80, 72, 104, 34);
  const fork = onCubic(...stem, 0.5);
  const side = c4(fork.x, fork.y, 64, 70, 70, 62, 72, 50);
  return {
    w: 128,
    h: 112,
    root: 'left',
    opacity: 0.6,
    draw: () =>
      plant(
        [
          { curve: stem, ts: [0.25, 0.45, 0.68], len: () => 17, spread: 52 },
          { curve: side, ts: [0.45], len: () => 13, spread: 52 },
        ],
        '',
        2.4,
      ) +
      blooming(
        v === 0 ? rose(106, 26, 16) + closedBud(72, 52, 14) : v === 1 ? rose(106, 26, 15) + rose(72, 42, 11) : closedBud(104, 38, 18) + closedBud(72, 52, 14),
      ),
  };
}

/** A flowering branch from a side: rising, drooping, or short and upright; small flowers along it. */
function blossomOf(v: 0 | 1 | 2): Motif {
  const stem = v === 0 ? c4(0, 112, 50, 104, 100, 64, 150, 40) : v === 1 ? c4(0, 10, 50, 14, 110, 40, 150, 84) : c4(0, 118, 30, 110, 60, 70, 78, 16);
  const fork = onCubic(...stem, 0.45);
  const end = v === 0 ? { x: 112, y: 58 } : v === 1 ? { x: 118, y: 22 } : { x: 96, y: 80 };
  const twig = c4(fork.x, fork.y, fork.x + (end.x - fork.x) * 0.3, fork.y + (end.y - fork.y) * 0.7, end.x - 8, end.y, end.x, end.y);
  const flowers = (curve: Curve, ts: number[]) =>
    ts
      .map((t) => {
        const at = onCubic(...curve, t);
        return flower(at.x, at.y, 8);
      })
      .join('');
  return {
    w: v === 2 ? 100 : 158,
    h: v === 1 ? 92 : 122,
    root: 'left',
    opacity: 0.6,
    draw: () =>
      plant(
        [
          { curve: stem, ts: [0.2, 0.5, 0.8], len: () => 14, spread: 50 },
          { curve: twig, ts: [0.5], len: () => 12, spread: 50 },
        ],
        '',
        2.4,
      ) + blooming(flowers(stem, [0.36, 0.64, 1]) + flowers(twig, [1])),
  };
}

/** A fern frond growing in from a side: rising, straight across, or hanging down. */
function frondOf(v: 0 | 1 | 2): Motif {
  const rachis = v === 0 ? c4(0, 80, 60, 72, 120, 48, 170, 20) : v === 1 ? c4(0, 40, 60, 38, 120, 36, 176, 32) : c4(0, 24, 60, 28, 120, 46, 166, 76);
  return {
    w: 184,
    h: v === 0 ? 96 : v === 1 ? 76 : 98,
    root: 'left',
    opacity: 0.6,
    draw: () =>
      plant([{ curve: rachis, ts: [0.18, 0.26, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9], len: (t) => 22 * (1.08 - t), spread: 64, pairs: true }], '', 2.4),
  };
}

export const MOTIFS: Readonly<Record<DecorationKind, Motif>> = {
  bough,
  trail,
  sprig,
  fern,
  meadow,
  vine,
  bud,
  garland,
  willow,
  laurel,
  tendril,
  spray,
  ivy: ivyOf(0),
  rose: roseOf(0),
  blossom: blossomOf(0),
  frond: frondOf(0),
};

/** Rounded petals with a dotted centre, or a bell hanging from the end of a stem. */
function gardenFlower(x: number, y: number, radius: number, shape: 'daisy' | 'poppy' | 'bell'): string {
  if (shape === 'bell') {
    const r = radius;
    return (
      `M${n(x)},${n(y - r)}Q${n(x - r)},${n(y - r / 2)} ${n(x - r)},${n(y + r / 2)}` +
      `Q${n(x - r / 2)},${n(y + r)} ${n(x)},${n(y + r / 2)}Q${n(x + r / 2)},${n(y + r)} ${n(x + r)},${n(y + r / 2)}` +
      `Q${n(x + r)},${n(y - r / 2)} ${n(x)},${n(y - r)}Z M${n(x)},${n(y + r / 2)}v${n(r / 2)}`
    );
  }
  const count = shape === 'daisy' ? 8 : 4;
  const point = (angle: number, r: number) => `${n(x + Math.cos(angle) * r)},${n(y + Math.sin(angle) * r)}`;
  const petals = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
    const spread = Math.PI / count;
    const base = point(angle, radius * 0.24);
    return `M${base}C${point(angle - spread, radius * 1.2)} ${point(angle + spread, radius * 1.2)} ${base}Z`;
  }).join('');
  const centre = radius * 0.24;
  return petals + `M${point(0, centre)}A${n(centre)},${n(centre)} 0 1 0 ${point(Math.PI, centre)}A${n(centre)},${n(centre)} 0 1 0 ${point(0, centre)}`;
}

/** A strip of flowers whose spacing, stems and blooms vary as it is widened. */
function flowerBed(style: 'daisies' | 'poppies' | 'bluebells'): Motif {
  const h = 104;
  return {
    ...meadow,
    h,
    draw: (width = meadow.w) => {
      const count = Math.max(1, Math.round(width / (style === 'poppies' ? 60 : 39)));
      const step = width / count;
      let stems = '';
      let foliage = '';
      let blooms = '';
      for (let i = 0; i < count; i++) {
        const seed = i * 7 + 73;
        const x = step * (i + 0.5);
        const lean = (wobble(seed) - 0.5) * step * 0.46;
        const top = 22 + wobble(seed + 1) * (style === 'daisies' ? 29 : 19);
        const bend = c4(x, h, x - lean * 0.6, 79, x + lean * 0.5, 48, x + lean, top);
        stems += cubicPath(...bend);
        foliage += leavesAlong(bend, [0.27, 0.52], (t) => 15 - t * 5, 51, style === 'poppies');
        if (style === 'bluebells') {
          for (let j = 0; j < 3; j++) {
            const side = j % 2 ? -1 : 1;
            const anchor = onCubic(...bend, 0.94 - j * 0.13);
            const bx = anchor.x + side * step * 0.23;
            const y = anchor.y - 5;
            stems += cubicPath(...c4(anchor.x, anchor.y, anchor.x, y - 10, bx, y - 10, bx, y));
            blooms += gardenFlower(bx, y + 6, Math.min(7, step * 0.16), 'bell');
          }
        } else {
          const radius = Math.min(step * 0.22, (style === 'poppies' ? 13 : 9) + wobble(seed + 2) * 4);
          blooms += gardenFlower(x + lean, top, radius, style === 'poppies' ? 'poppy' : 'daisy');
        }
      }
      return el('path', { d: stems, 'stroke-width': 2.1 }) + el('path', { d: foliage, 'stroke-width': 1.4 }) + blooming(blooms);
    },
  };
}

/** A low flowering border or a series of curved stems with berries and buds. */
function gardenVine(buds: boolean): Motif {
  const h = buds ? 74 : 62;
  return {
    ...vine,
    h,
    draw: (width = vine.w) => {
      const bend = c4(0, h, width * 0.28, 38, width * 0.7, h - 4, width, h - 19);
      const count = Math.max(2, Math.round(width / (buds ? 42 : 34)));
      const ts = Array.from({ length: count }, (_, i) => (i + 0.5) / count);
      let shoots = '';
      let blooms = '';
      for (const [i, t] of ts.entries()) {
        const stem = onCubic(...bend, t);
        const x = stem.x + (wobble(i + 100) - 0.5) * Math.min(12, (width / count) * 0.4);
        const y = stem.y - 17 - wobble(i + 104) * (buds ? 18 : 9);
        shoots += cubicPath(...c4(stem.x, stem.y, stem.x + 7, y + 12, x, y + 5, x, y));
        blooms += buds && i % 3 !== 0 ? closedBud(x, y, 10) : gardenFlower(x, y, Math.min((width / count) * 0.19, 9), 'daisy');
      }
      return plant([{ curve: bend, ts, len: () => 12, spread: 48, pairs: buds }], shoots, 2.2) + blooming(blooms);
    },
  };
}

/** A hanging border in deeper swags, with either roses or a row of bells at different heights. */
function gardenGarland(bells: boolean): Motif {
  return {
    ...garland,
    h: 108,
    draw: (width = garland.w) => {
      const count = Math.max(1, Math.round(width / 176));
      const each = width / count;
      let stems = '';
      let foliage = '';
      let blooms = '';
      for (let i = 0; i < count; i++) {
        const left = i * each + 6;
        const right = (i + 1) * each - 6;
        const dip = bells ? 50 + (i % 2) * 10 : 74;
        const part = swag(left, right, dip);
        stems += part.stem;
        foliage += part.leaves;
        const mid = (left + right) / 2;
        if (bells) {
          for (const side of [-1, 0, 1]) {
            const x = mid + side * each * 0.17;
            const y = dip + (side ? 14 : 31);
            stems += cubicPath(...c4(mid, dip, mid + side * each * 0.08, dip, x, dip + 3, x, y - 8));
            blooms += gardenFlower(x, y, Math.min(9, each * 0.07), 'bell');
          }
        } else {
          blooms += rose(mid, dip, Math.min(15, each * 0.13));
          for (const side of [-1, 1]) {
            const x = mid + side * each * 0.22;
            stems += cubicPath(...c4(mid, dip, mid + side * each * 0.09, dip - 3, x, dip - 1, x, dip - 14));
            blooms += closedBud(x, dip - 14, 11);
          }
        }
      }
      return el('path', { d: stems, 'stroke-width': 2.3 }) + el('path', { d: foliage, 'stroke-width': 1.45 }) + blooming(blooms);
    },
  };
}

/** Each drawing's variants, the drawing itself first: all of a kind grow from the same side and are drawn alike. */
export const VARIANTS: Readonly<Record<DecorationKind, readonly Motif[]>> = {
  bough: [bough, boughBerries, boughFlowers],
  trail: [trail, trailBerries, trailFlowers],
  sprig: [sprig, sprigTall, sprigTwin],
  fern: [fern, fernUpright, fernPair],
  meadow: [meadow, meadowOf('grass'), meadowOf('buds'), flowerBed('daisies'), flowerBed('poppies'), flowerBed('bluebells')],
  vine: [vine, vineOf('flowers'), vineOf('straight'), gardenVine(false), gardenVine(true)],
  bud: [bud, budPair, budClosed],
  garland: [garland, garlandOf('flowers'), garlandOf('shallow'), gardenGarland(false), gardenGarland(true)],
  willow: [willow, willowShort, willowMiddle],
  laurel: [laurel, laurelBranch, laurelWide],
  tendril: [tendril, tendrilLong, tendrilBerries],
  spray: [spray, sprayUp, sprayDown],
  ivy: [ivyOf(0), ivyOf(1), ivyOf(2)],
  rose: [roseOf(0), roseOf(1), roseOf(2)],
  blossom: [blossomOf(0), blossomOf(1), blossomOf(2)],
  frond: [frondOf(0), frondOf(1), frondOf(2)],
};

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
