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
    for (let i = 0; i < count; i++) {
      const x = step * (i + 0.5) + (wobble(i + 1) - 0.5) * step * 0.3;
      const top = 18 + wobble(i + 7) * 30;
      const lean = (wobble(i + 3) - 0.5) * 12;
      stalks += `M${n(x)},92C${n(x)},${n(72)} ${n(x - lean)},${n(top + 24)} ${n(x + lean * 0.4)},${n(top)}`;
      heads += flower(x + lean * 0.4, top, 10 + wobble(i + 5) * 3) + leaf(x - lean * 0.2, top + 34, i % 2 ? -30 : -150, 14);
    }
    // Tufts of grass between the stalks.
    const tufts = Math.max(2, Math.round(width / 24));
    for (let i = 0; i < tufts; i++) {
      const x = (width / tufts) * (i + 0.5);
      const side = i % 2 ? 1 : -1;
      stalks += `M${n(x)},92Q${n(x + side * 3)},80 ${n(x + side * 8)},${n(70 + wobble(i + 11) * 8)}`;
    }
    return el('path', { d: stalks, 'stroke-width': 2.2 }) + el('path', { d: heads, 'stroke-width': 1.5 });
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
    el('path', { d: flower(26, 22, 13) + leaf(24, 92, -150, 18) + leaf(23, 70, -30, 16), 'stroke-width': 1.5 }),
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
};

/** The side of the page a motif grows from, as it is placed (a mirrored bough grows from the right). */
export function rootSide(kind: DecorationKind, flip = false): 'left' | 'right' | 'bottom' | 'top' | null {
  const root = MOTIFS[kind].root;
  return root === 'left' && flip ? 'right' : root;
}
