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
  draw(): string;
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

/** A small spray of leaves on a curved stem, a few berries at its foot, standing free in a gap. */
const spray: Motif = {
  w: 112,
  h: 72,
  root: null,
  opacity: 0.55,
  draw: () => {
    const stem: [P, P, P, P] = [
      { x: 14, y: 62 },
      { x: 40, y: 60 },
      { x: 74, y: 44 },
      { x: 104, y: 12 },
    ];
    return (
      el('path', { d: cubicPath(...stem), 'stroke-width': 2.6 }) +
      el('path', { d: leavesAlong(stem, [0.3, 0.48, 0.64, 0.8, 0.93], (t) => 20 - t * 9, 48, false) + leaf(104, 12, -48, 12), 'stroke-width': 1.6 }) +
      `<g opacity="0.85">` +
      berry(22, 61, -6, -9, 3.2) +
      berry(22, 61, 2, -11, 2.8) +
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

/** A vine hanging from the top of the page in a swag, berries at its lowest point. */
const garland: Motif = {
  w: 240,
  h: 96,
  root: 'top',
  opacity: 0.6,
  draw: () => {
    const left: [P, P, P, P] = [
      { x: 18, y: 0 },
      { x: 26, y: 36 },
      { x: 78, y: 70 },
      { x: 124, y: 66 },
    ];
    const right: [P, P, P, P] = [
      { x: 124, y: 66 },
      { x: 168, y: 62 },
      { x: 204, y: 34 },
      { x: 222, y: 4 },
    ];
    const ts = [0.22, 0.4, 0.58, 0.76, 0.92];
    return (
      el('path', { d: cubicPath(...left) + cubicPath(...right).replace(/^M[^C]+/, '') + 'M222,4Q230,0 232,8Q232,14 226,12', 'stroke-width': 2.7 }) +
      el('path', { d: leavesAlong(left, ts, () => 18, 55, false) + leavesAlong(right, ts.slice(0, 4), () => 17, 55, false), 'stroke-width': 1.55 }) +
      `<g opacity="0.85">` +
      berry(124, 66, -6, 12, 3.4) +
      berry(124, 66, 2, 15, 3.2) +
      berry(124, 66, 9, 10, 3) +
      `</g>`
    );
  },
};

/** Two laurel branches meeting at their foot, standing free like a half wreath. */
const laurel: Motif = {
  w: 140,
  h: 112,
  root: null,
  opacity: 0.58,
  draw: () => {
    const branch = (sign: 1 | -1): [P, P, P, P] => [
      { x: 70 - sign * 4, y: 106 },
      { x: 70 - sign * 44, y: 104 },
      { x: 70 - sign * 64, y: 66 },
      { x: 70 - sign * 50, y: 12 },
    ];
    const ts = [0.2, 0.34, 0.48, 0.62, 0.76, 0.9];
    return (
      el('path', { d: cubicPath(...branch(1)) + cubicPath(...branch(-1)) + 'M66,106L76,110M74,106L64,110', 'stroke-width': 2.4 }) +
      el('path', { d: leavesAlong(branch(1), ts, () => 17, 38, true) + leavesAlong(branch(-1), ts, () => 17, 38, true), 'stroke-width': 1.5 }) +
      `<g opacity="0.85">` +
      berry(70, 104, -3, -9, 3) +
      berry(70, 104, 4, -8, 2.8) +
      `</g>`
    );
  },
};

/** A strip of meadow along the foot of the page: grass, and three small flowers on their stalks. */
const meadow: Motif = {
  w: 200,
  h: 92,
  root: 'bottom',
  opacity: 0.6,
  draw: () => {
    const flower = (x: number, y: number, r: number) =>
      [0, 72, 144, 216, 288].map((deg) => leaf(x, y, deg - 90, r)).join('') + `M${x + 2},${y}A2,2 0 1 0 ${x - 2},${y}A2,2 0 1 0 ${x + 2},${y}`;
    return (
      // The flowers' stalks, and the grass.
      el('path', {
        d:
          'M48,92C48,72 42,52 46,34M108,92C110,70 116,50 112,22M160,92C158,76 152,62 156,48' +
          'M10,92Q14,80 8,70M22,92Q24,78 32,70M66,92Q64,82 58,74M80,92Q84,80 92,74M130,92Q128,80 122,72M140,92Q146,82 150,78M178,92Q180,82 188,76M192,92Q190,84 184,80',
        'stroke-width': 2.2,
      }) +
      el('path', {
        d: flower(46, 30, 11) + flower(112, 18, 13) + flower(156, 44, 10) + leaf(46, 64, -150, 14) + leaf(111, 58, -30, 16) + leaf(156, 70, -150, 12),
        'stroke-width': 1.5,
      })
    );
  },
};

export const MOTIFS: Readonly<Record<DecorationKind, Motif>> = { bough, trail, sprig, fern, meadow, garland, laurel, spray };

/** The side of the page a motif grows from, as it is placed (a mirrored bough grows from the right). */
export function rootSide(kind: DecorationKind, flip = false): 'left' | 'right' | 'bottom' | 'top' | null {
  const root = MOTIFS[kind].root;
  return root === 'left' && flip ? 'right' : root;
}
