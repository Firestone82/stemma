import { DecorationDensity, DecorationInk, DecorationKind, DecorationPlace } from '../model/types';
import { INK, MOTIFS, Motif, motifOf, rootSide } from './decoration-motifs';
import { palette } from './heritage';
import { Rect } from './poster-types';
import { el, n } from './svg';

/** An ornament where it is drawn on the page, in the page's units. */
export interface PlacedDecoration extends Rect {
  kind: DecorationKind;
  variant?: number;
  flip: boolean;
  rooted: boolean;
}

/**
 * Where the first set's ornaments went by themselves (for prints saved with it, PrintSettings.classicDecorations):
 * a bough growing in from a side of the page and, along its foot, a trailing branch and a sprig, each out of the
 * border and clear of the chart, the lettering and the frame's ornaments. When none of those fits, small sprays
 * in the widest gaps the chart leaves.
 */
export function classicAutoDecorations(
  border: Rect,
  occupied: readonly Rect[],
  lettering: readonly Rect[],
  reserved: readonly Rect[],
  cards: { count: number; width: number },
  density: DecorationDensity = 'normal',
): PlacedDecoration[] {
  const short = Math.min(border.w, border.h);
  if (short <= 0) return [];
  const stops = [0, 1, 0.5, 0.25, 0.75, 0.125, 0.875, 0.375, 0.625, 0.0625, 0.1875, 0.3125, 0.4375, 0.5625, 0.6875, 0.8125, 0.9375];
  const obstacles = [...occupied, ...lettering, ...reserved];
  const placed: PlacedDecoration[] = [];
  const fits = (box: Rect) => {
    const inside =
      box.x >= border.x - 0.5 && box.y >= border.y - 0.5 && box.x + box.w <= border.x + border.w + 0.5 && box.y + box.h <= border.y + border.h + 0.5;
    if (!inside) return false;
    const buffer = short * 0.012;
    const padded = { x: box.x - buffer, y: box.y - buffer, w: box.w + buffer * 2, h: box.h + buffer * 2 };
    return !obstacles.some((r) => overlaps(padded, r)) && !placed.some((r) => overlaps(padded, r));
  };
  /** The biggest of these that fits, standing on the border. */
  const best = (kind: DecorationKind, fractions: readonly number[], at: (w: number, h: number, stop: number) => { box: Rect; flip: boolean }[]) => {
    const motif = MOTIFS[kind];
    for (const fraction of fractions) {
      const h = fraction * short;
      const w = (motif.w / motif.h) * h;
      for (const stop of stops) {
        for (const { box, flip } of at(w, h, stop)) {
          if (fits(box)) return { ...box, kind, flip, rooted: true };
        }
      }
    }
    return undefined;
  };
  const bough = best('bough', [0.42, 0.34, 0.27, 0.2, 0.15], (w, h, stop) => {
    const y = border.y + (border.h - h) * (0.12 + stop * 0.88);
    return [
      { box: { x: border.x, y, w, h }, flip: false },
      { box: { x: border.x + border.w - w, y, w, h }, flip: true },
    ];
  });
  if (bough) placed.push(bough);
  const foot = (w: number, h: number, stop: number) => ({ x: border.x + (border.w - w) * stop, y: border.y + border.h - h, w, h });
  // The trailing branch rises away from its corner; the sprig leans in towards the middle of the page.
  // Its width a share of the shorter side, as for the others its height.
  const trail = best(
    'trail',
    [0.59, 0.46, 0.34, 0.26, 0.19].map((f) => (f * MOTIFS.trail.h) / MOTIFS.trail.w),
    (w, h, stop) => [{ box: foot(w, h, stop), flip: stop > 0.5 }],
  );
  if (trail) placed.push(trail);
  const sprig = best('sprig', [0.3, 0.24, 0.19, 0.15, 0.12], (w, h, stop) => [{ box: foot(w, h, stop), flip: stop < 0.5 }]);
  if (sprig) placed.push(sprig);
  if (density === 'sparse') return placed.length ? placed.slice(0, 1) : sprays(border, obstacles, [], cards, 1);
  if (density === 'dense') {
    const limit = placed.length ? 6 - placed.length : Math.min(10, 5 + Math.floor(cards.count / 24));
    return [...placed, ...sprays(border, [...obstacles, ...placed], [], cards, limit, 0.14)];
  }
  return placed.length ? placed : sprays(border, obstacles, [], cards);
}

const SPRAY_LIMIT = 7;

/** Small sprays in the gaps left by the chart and the lettering, the widest gaps first. */
export function sprays(
  area: Rect,
  occupied: readonly Rect[],
  lettering: readonly Rect[],
  cards: { count: number; width: number },
  limit = Math.min(SPRAY_LIMIT, 2 + Math.floor(cards.count / 24)),
  spacing = 0.24,
): PlacedDecoration[] {
  const short = Math.min(area.w, area.h);
  const gap = short * 0.012;
  const minVisible = short * 0.017;
  const minRadius = short * 0.032;
  const maxRadius = Math.min(short * 0.072, Math.max(short * 0.028, cards.width * 0.86));
  const columns = Math.min(48, Math.ceil((area.w / short) * 18));
  const rows = Math.min(48, Math.ceil((area.h / short) * 18));
  const candidates: { x: number; y: number; radius: number }[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const dx = ((col + 0.5) / columns) * area.w;
      const dy = ((row + 0.5) / rows) * area.h;
      const at = { x: area.x + dx, y: area.y + dy };
      const edge = Math.min(dx, dy, area.w - dx, area.h - dy);
      const paperClearance = clearance(at, lettering, edge) - gap;
      if (paperClearance < minVisible) continue;
      const radius = clearance(at, occupied, paperClearance + gap) - gap;
      if (radius >= minVisible) candidates.push({ ...at, radius });
    }
  }
  candidates.sort((a, b) => b.radius - a.radius);
  const first = candidates[0];
  if (!first) return [];
  const chosen = first.radius < minRadius ? [first] : [];
  for (const at of first.radius < minRadius ? [] : candidates) {
    if (at.radius < minRadius || chosen.length === limit) break;
    // A different pocket rather than another spray next to the first one in a wide gap.
    if (chosen.some((other) => Math.hypot(at.x - other.x, at.y - other.y) < Math.max(short * spacing, Math.min(short * 0.34, other.radius)))) continue;
    chosen.push({ ...at, radius: Math.min(at.radius, maxRadius * 0.84) });
  }
  const motif = MOTIFS.spray;
  return chosen.map((at, i) => {
    // The spray reaches half its width each way from its middle.
    const k = (at.radius * 2) / motif.w;
    const w = motif.w * k;
    const h = motif.h * k;
    return { kind: 'spray', x: at.x - w / 2, y: at.y - h / 2, w, h, flip: i % 2 === 1, rooted: false };
  });
}

/** Ornaments placed by hand where they go on this page: those that grow out of the border stand on it. */
export function placeDecorations(list: readonly DecorationPlace[], page: { w: number; h: number }, border: Rect): PlacedDecoration[] {
  const short = Math.min(page.w, page.h);
  return list.map((d) => {
    const motif = motifOf(d);
    const aspect = (motif.w / motif.h) * stretchOf(d);
    const h = Math.min(d.size * short, border.h, border.w / aspect);
    const w = aspect * h;
    const out: PlacedDecoration = { kind: d.kind, variant: d.variant, x: d.x * page.w, y: d.y * page.h, w, h, flip: !!d.flip, rooted: !!d.rooted };
    // Inside the border, whatever paper it was placed on: nothing reaches past the frame onto the edge of the paper.
    const inside = { ...out, x: Math.min(border.x + border.w - w, Math.max(border.x, out.x)), y: Math.min(border.y + border.h - h, Math.max(border.y, out.y)) };
    return d.rooted ? root(inside, border) : inside;
  });
}

/** How many times as wide as its drawing an ornament is drawn: 1 for a drawing that cannot be drawn wider. */
export function stretchOf(d: { kind: DecorationKind; stretch?: number }): number {
  return MOTIFS[d.kind].stretches && d.stretch && d.stretch > 0 ? d.stretch : 1;
}

/** An ornament moved onto the side of the border it grows from. */
export function root(d: PlacedDecoration, border: Rect): PlacedDecoration {
  const side = rootSide(d.kind, d.flip);
  if (side === 'left') return { ...d, x: border.x };
  if (side === 'right') return { ...d, x: border.x + border.w - d.w };
  if (side === 'bottom') return { ...d, y: border.y + border.h - d.h };
  if (side === 'top') return { ...d, y: border.y };
  return d;
}

/** Ornaments as a page keeps them (see PrintSettings.decorations). */
export function decorationPlaces(list: readonly PlacedDecoration[], page: { w: number; h: number }): DecorationPlace[] {
  const short = Math.min(page.w, page.h);
  return list.map((d) => {
    const place: DecorationPlace = { kind: d.kind, x: d.x / page.w, y: d.y / page.h, size: d.h / short };
    if (d.variant) place.variant = d.variant;
    const motif = motifOf(d);
    const stretch = d.w / ((motif.w / motif.h) * d.h);
    if (motif.stretches && Math.abs(stretch - 1) > 0.001) place.stretch = Math.round(stretch * 1000) / 1000;
    if (d.flip) place.flip = true;
    if (d.rooted) place.rooted = true;
    return place;
  });
}

/**
 * The ornaments drawn, behind the chart; each marked with its place in the list, for the print studio to find.
 * `short` is the page's shorter side: a drawing in the page's measure (Motif.measured) is drawn with lines of
 * about the same weight on the page at any size, so that big and small ornaments look drawn with one pen.
 */
export function drawDecorations(list: readonly PlacedDecoration[], ink: DecorationInk = 'light', automatic = false, short?: number): string {
  const weight = INK[ink];
  return list
    .map((d, i) => {
      const motif = motifOf(d);
      const k = d.h / motif.h;
      const pen = penScale(motif, k, short);
      return el(
        'g',
        {
          class: 'pp-decoration',
          'data-decoration': String(i),
          'data-kind': d.kind,
          transform: `translate(${n(d.x + (d.flip ? d.w : 0))},${n(d.y)}) scale(${n(d.flip ? -k : k)},${n(k)})`,
          fill: 'none',
          stroke: palette.muted,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity: n(Math.max(automatic ? 0.55 : 0, motif.opacity * weight.opacity)),
          'pointer-events': 'none',
          'aria-hidden': 'true',
        },
        // Every line of the drawing heavier or lighter by the strength asked for.
        motif
          .draw(d.w / k)
          .replace(
            /stroke-width="([\d.]+)"/g,
            (_, w: string) => `stroke-width="${n(Math.max(Number(w) * pen, automatic && !motif.measured ? 1.15 / k : 0) * weight.stroke)}"`,
          ),
      );
    })
    .join('');
}

/** How much heavier a drawing's lines are drawn than its own weights, at `k` times its size on a page `short` across. */
function penScale(motif: Motif, k: number, short: number | undefined): number {
  if (!motif.measured || !short || k <= 0) return 1;
  const unit = short / 1000;
  // Its lines as heavy as at its own size, within a quarter: a small drawing is not drawn with a blunt pen.
  return Math.min(1.25 * unit, Math.max(0.8 * unit, k)) / k;
}

/** How tall a drawing in the page's measure is at its own size, as a share of the page's shorter side. */
export function naturalSize(motif: Motif): number {
  return motif.measured ? motif.h / 1000 : 0.15;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Distance to the nearest obstacle, capped by the space left at the edge of the sheet. */
function clearance(at: { x: number; y: number }, obstacles: readonly Rect[], limit: number): number {
  let best = limit * limit;
  for (const { x, y, w, h } of obstacles) {
    const dx = Math.max(0, x - at.x, at.x - x - w);
    const dy = Math.max(0, y - at.y, at.y - y - h);
    best = Math.min(best, dx * dx + dy * dy);
    if (best === 0) break;
  }
  return Math.sqrt(best);
}
