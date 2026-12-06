import { ChronicleDecorationKind, DecorationDensity } from '../model/types';
import { MOTIFS } from './decoration-motifs';
import { PlacedDecoration, naturalSize } from './decorations';
import { Rect } from './poster-types';

/** How many ornaments the page places by itself, at each density. */
const LIMIT: Readonly<Record<DecorationDensity, number>> = { sparse: 2, normal: 4, dense: 7 };
/** The sizes tried, as shares of a drawing's own size (Motif.measured): it is never drawn smaller than the last. */
const SCALES = [1.2, 1, 0.86, 0.74, 0.63, 0.54, 0.46, 0.4];
/** Where along a side of the page a drawing is tried, as shares of the room along it. */
const STOPS = [0.5, 0.25, 0.75, 0, 1, 0.125, 0.875, 0.375, 0.625];

type Group = 'side' | 'foot' | 'top' | 'free';

interface Candidate extends PlacedDecoration {
  group: Group;
  score: number;
}

/** What the page places by itself, by group, and how much each is wanted when it fits. */
const OFFER: readonly { kind: ChronicleDecorationKind; group: Group; weight: number; maxStretch?: number }[] = [
  { kind: 'branch', group: 'side', weight: 1 },
  { kind: 'climber', group: 'side', weight: 0.9 },
  { kind: 'briar', group: 'side', weight: 0.85 },
  { kind: 'wildflowers', group: 'foot', weight: 1, maxStretch: 6 },
  { kind: 'bracken', group: 'foot', weight: 0.9, maxStretch: 1.7 },
  { kind: 'shoot', group: 'foot', weight: 0.45 },
  { kind: 'festoon', group: 'top', weight: 0.9, maxStretch: 3.2 },
  { kind: 'weeping', group: 'top', weight: 0.85 },
  { kind: 'wreath', group: 'free', weight: 0.6 },
  { kind: 'posy', group: 'free', weight: 0.55 },
];

/**
 * Where ornaments go by themselves: the biggest open places about the tree are filled first, each with a drawing
 * that suits it, standing on the border it grows from (a bough or ivy in a tall gap at a side, a meadow or ferns in
 * a band along the foot, a garland or a weeping branch under the top) or, in a gap of its own, a half wreath or a
 * posy. Every one keeps clear of the cards, the lines, the lettering, the frame's flourishes and the others, and is
 * as big as the gap and the paper allow, up to a little over its own size (a share of the page's shorter side).
 * The kinds and the groups take turns, so that one page has a few different ones rather than the same one twice.
 */
export function autoDecorations(border: Rect, short: number, obstacles: readonly Rect[], density: DecorationDensity = 'normal'): PlacedDecoration[] {
  if (border.w <= 0 || border.h <= 0 || short <= 0) return [];
  const pad = short * 0.012;
  const clear = (box: Rect) => !obstacles.some((r) => touches(box, r, pad));
  const candidates: Candidate[] = [];
  const bottom = border.y + border.h;
  for (const offer of OFFER) {
    const motif = MOTIFS[offer.kind];
    const natural = naturalSize(motif) * short;
    for (const scale of SCALES) {
      const h = natural * scale;
      const w = (motif.w / motif.h) * h;
      if (h > border.h || w > border.w) continue;
      const add = (box: Rect, flip: boolean, rooted: boolean) => {
        if (!clear(box)) return;
        candidates.push({ ...box, kind: offer.kind, flip, rooted, group: offer.group, score: box.w * box.h * offer.weight });
      };
      if (offer.group === 'side') {
        for (const stop of STOPS) {
          const y = border.y + (border.h - h) * stop;
          add({ x: border.x, y, w, h }, false, true);
          add({ x: border.x + border.w - w, y, w, h }, true, true);
        }
      } else if (offer.group === 'free') {
        const step = Math.max(h, w) / 3;
        for (let y = border.y + pad; y + h <= bottom - pad; y += step) {
          for (let x = border.x + pad; x + w <= border.x + border.w - pad; x += step) add({ x, y, w, h }, x + w / 2 > border.x + border.w / 2, false);
        }
      } else {
        const y = offer.group === 'foot' ? bottom - h : border.y;
        if (offer.maxStretch) {
          // As wide as the open stretch along the border, within what the drawing can be stretched to.
          for (const [from, to] of openRuns(border, y, h, obstacles, pad)) {
            const room = to - from;
            if (room < w * 0.8) continue;
            const wide = Math.min(room, w * offer.maxStretch);
            add({ x: from + (room - wide) / 2, y, w: wide, h }, false, true);
          }
        } else {
          for (const stop of STOPS) {
            const x = border.x + (border.w - w) * stop;
            add({ x, y, w, h }, offer.group === 'top' ? stop > 0.5 : stop < 0.5, true);
          }
        }
      }
    }
  }
  const placed: Candidate[] = [];
  const limit = LIMIT[density];
  while (placed.length < limit) {
    let best: Candidate | undefined;
    let bestScore = 0;
    for (const c of candidates) {
      const kinds = placed.filter((p) => p.kind === c.kind).length;
      const groups = placed.filter((p) => p.group === c.group).length;
      const score = c.score * 0.3 ** kinds * 0.55 ** groups;
      if (score > bestScore && !placed.some((p) => touches(c, p, pad * 2))) {
        best = c;
        bestScore = score;
      }
    }
    if (!best) break;
    placed.push(best);
  }
  return placed.map(({ group: _group, score: _score, ...d }) => d);
}

/** The stretches along the border, `h` deep from `y`, that nothing stands in, from left to right. */
function openRuns(border: Rect, y: number, h: number, obstacles: readonly Rect[], pad: number): [number, number][] {
  const blocked = obstacles
    .filter((r) => r.y < y + h + pad && r.y + r.h > y - pad)
    .map((r): [number, number] => [r.x - pad, r.x + r.w + pad])
    .sort((a, b) => a[0] - b[0]);
  const runs: [number, number][] = [];
  let at = border.x;
  for (const [a, b] of blocked) {
    if (a > at) runs.push([at, Math.min(a, border.x + border.w)]);
    at = Math.max(at, b);
  }
  if (at < border.x + border.w) runs.push([at, border.x + border.w]);
  return runs.filter(([a, b]) => b > a);
}

function touches(a: Rect, b: Rect, pad: number): boolean {
  return a.x - pad < b.x + b.w && b.x < a.x + a.w + pad && a.y - pad < b.y + b.h && b.y < a.y + a.h + pad;
}
