import { DecorationKind } from '../model/types';
import { el, n } from './svg';

/**
 * A drawing a page can be decorated with, in its own units: how big it is, and the side of it that grows out of
 * the border (its stems start right on that edge of the box), if any.
 */
export interface Motif {
  w: number;
  h: number;
  /** Drawn as it is (not mirrored), the side it grows from. */
  root: 'left' | 'bottom' | null;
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

/** A small spray of leaves, standing free in a gap. */
const spray: Motif = {
  w: 88,
  h: 56,
  root: null,
  opacity: 0.55,
  draw: () =>
    `<g transform="translate(44,35)">` +
    el('path', {
      d:
        'M-43,18C-13,17 12,8 34,-18M-20,14Q-17,3 -7,-4M-3,10Q7,19 20,15M14,1Q18,-12 16,-23M24,-8Q33,-6 42,-14' +
        'M-7,-4Q-7,-12 1,-14Q2,-6 -7,-4ZM16,-23Q10,-28 14,-34Q20,-31 16,-23ZM34,-18Q34,-25 40,-27Q42,-21 34,-18Z',
      'stroke-width': 3.15,
    }) +
    `</g>`,
};

export const MOTIFS: Readonly<Record<DecorationKind, Motif>> = { bough, trail, sprig, spray };

/** The side of the page a motif grows from, as it is placed (a mirrored bough grows from the right). */
export function rootSide(kind: DecorationKind, flip = false): 'left' | 'right' | 'bottom' | null {
  const root = MOTIFS[kind].root;
  return root === 'left' && flip ? 'right' : root;
}
