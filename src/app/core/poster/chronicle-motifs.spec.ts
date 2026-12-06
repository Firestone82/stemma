import { CHRONICLE_DECORATION_KINDS } from '../model/types';
import { autoDecorations } from './auto-decorations';
import { CHRONICLE_VARIANTS } from './chronicle-motifs';
import { MOTIFS, isLegacyKind } from './decoration-motifs';
import { drawDecorations, naturalSize } from './decorations';

/** Every point a drawing's paths pass through (end points and control points of its commands). */
function points(svg: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) {
    for (const [, x, y] of d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) out.push({ x: Number(x), y: Number(y) });
  }
  return out;
}

describe('the chronicle set of ornaments', () => {
  it('has three different drawings of each kind, in four groups', () => {
    for (const kind of CHRONICLE_DECORATION_KINDS) {
      const all = CHRONICLE_VARIANTS[kind];
      expect(all.length).toBe(3);
      expect(new Set(all.map((m) => m.draw())).size).toBe(3);
      expect(new Set(all.map((m) => m.root)).size).toBe(1);
      expect(isLegacyKind(kind)).toBe(false);
    }
    const roots = new Set(CHRONICLE_DECORATION_KINDS.map((k) => MOTIFS[k].root));
    expect(roots).toEqual(new Set(['left', 'bottom', 'top', null]));
  });

  it('reaches the side it grows from and stays inside its box', () => {
    for (const kind of CHRONICLE_DECORATION_KINDS) {
      for (const motif of CHRONICLE_VARIANTS[kind]) {
        for (const width of motif.stretches ? [motif.w, motif.w * 2.6] : [motif.w]) {
          const svg = motif.draw(width);
          expect(svg).not.toMatch(/NaN|Infinity/);
          const pts = points(svg);
          const near = (v: number, to: number) => Math.abs(v - to) < 0.5;
          if (motif.root === 'left') expect(pts.some((q) => near(q.x, 0))).toBe(true);
          if (motif.root === 'bottom') expect(pts.some((q) => near(q.y, motif.h))).toBe(true);
          if (motif.root === 'top') expect(pts.some((q) => near(q.y, 0))).toBe(true);
          // End points only (control points may swing a little wider): within the box, give or take a pen's width.
          const ends = [...svg.matchAll(/(?<=[MLQC ])(-?[\d.]+),(-?[\d.]+)(?=[MLQCAZlL"]|$)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
          for (const q of ends) {
            expect(q.x).toBeGreaterThan(-6);
            expect(q.y).toBeGreaterThan(-6);
            expect(q.x).toBeLessThan(width + 6);
            expect(q.y).toBeLessThan(motif.h + 6);
          }
        }
      }
    }
  });

  it('grows more plants on a wider meadow without repeating one stretch of it', () => {
    const meadow = MOTIFS.wildflowers;
    const narrow = meadow.draw(meadow.w);
    const wide = meadow.draw(meadow.w * 3);
    expect(wide.length).toBeGreaterThan(narrow.length * 2.2);
    // Not the narrow one three times over: its first stems are not where the wide one's are.
    expect(wide.slice(0, 200)).not.toBe(narrow.slice(0, 200));
  });

  it('draws every ornament with the same pen on the page, whatever its size', () => {
    const widthOn = (h: number) => {
      const motif = MOTIFS.branch;
      const svg = drawDecorations([{ kind: 'branch', x: 0, y: 0, w: (motif.w / motif.h) * h, h, flip: false, rooted: true }], 'strong', false, 1000);
      const scale = Number(/scale\(([\d.]+)/.exec(svg)?.[1]);
      return Number(/stroke-width="([\d.]+)"/.exec(svg)?.[1]) * scale;
    };
    // At its own size (360 units on a page 1000 across) as drawn; at half and twice its size within a quarter of that.
    const own = widthOn(360);
    expect(widthOn(180) / own).toBeGreaterThan(0.75);
    expect(widthOn(720) / own).toBeLessThan(1.3);
  });

  it('is as big on the page as a share of its shorter side', () => {
    expect(naturalSize(MOTIFS.branch)).toBeCloseTo(0.36);
  });
});

describe('ornaments the page places by itself', () => {
  const border = { x: 20, y: 20, w: 1374, h: 960 };
  const short = 1000;

  it('fills the open places with different kinds, standing on the border', () => {
    const chart = { x: 330, y: 240, w: 760, h: 520 };
    const placed = autoDecorations(border, short, [chart]);
    expect(placed.length).toBe(4);
    expect(new Set(placed.map((d) => d.kind)).size).toBe(4);
    for (const d of placed) {
      const side = MOTIFS[d.kind].root;
      if (side === 'left') expect(d.flip ? d.x + d.w : d.x).toBeCloseTo(d.flip ? border.x + border.w : border.x);
      if (side === 'bottom') expect(d.y + d.h).toBeCloseTo(border.y + border.h);
      if (side === 'top') expect(d.y).toBeCloseTo(border.y);
      expect(overlaps(d, chart)).toBe(false);
    }
    for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
  });

  it('stretches a band along the foot to the open stretch under the tree', () => {
    const chart = { x: 20, y: 20, w: 1374, h: 700 };
    const placed = autoDecorations(border, short, [chart], 'sparse');
    const band = placed.find((d) => d.kind === 'wildflowers' || d.kind === 'bracken');
    expect(band).toBeDefined();
    expect(band!.w / band!.h).toBeGreaterThan(MOTIFS[band!.kind].w / MOTIFS[band!.kind].h);
  });

  it('keeps clear of the lines and the lettering, and places nothing on a full page', () => {
    const line = { x: 20, y: 500, w: 1374, h: 4 };
    for (const d of autoDecorations(border, short, [line], 'dense')) expect(overlaps(d, line)).toBe(false);
    expect(autoDecorations(border, short, [border])).toEqual([]);
  });

  it('places more or fewer as asked', () => {
    const chart = { x: 400, y: 300, w: 600, h: 400 };
    const count = (density: 'sparse' | 'normal' | 'dense') => autoDecorations(border, short, [chart], density).length;
    expect(count('sparse')).toBeLessThan(count('normal'));
    expect(count('normal')).toBeLessThan(count('dense'));
  });
});

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
