import { LEGACY_DECORATION_KINDS } from '../model/types';
import { MOTIFS, VARIANTS } from './decoration-motifs';
import { classicAutoDecorations as autoDecorations, decorationPlaces, drawDecorations, placeDecorations, sprays } from './decorations';

describe('poster decorations', () => {
  const page = { x: 0, y: 0, w: 600, h: 400 };
  const cards = { count: 48, width: 80 };

  it('grows a bough from a side and a trailing branch and a sprig from the foot, each standing on the border', () => {
    const placed = autoDecorations(page, [], [], [], cards);
    expect(placed.map((d) => d.kind)).toEqual(['bough', 'trail', 'sprig']);
    const [bough, trail, sprig] = placed;
    expect(bough.flip ? bough.x + bough.w : bough.x).toBeCloseTo(bough.flip ? page.w : 0);
    expect(trail.y + trail.h).toBeCloseTo(page.h);
    expect(sprig.y + sprig.h).toBeCloseTo(page.h);
    expect(placed.every((d) => d.rooted)).toBe(true);
  });

  it('places fewer or more ornaments as space allows', () => {
    const sparse = autoDecorations(page, [], [], [], cards, 'sparse');
    const standard = autoDecorations(page, [], [], [], cards);
    const dense = autoDecorations(page, [], [], [], cards, 'dense');
    expect(sparse).toHaveLength(1);
    expect(standard.length).toBeGreaterThan(sparse.length);
    expect(dense.length).toBeGreaterThan(standard.length);
  });

  it('keeps fine automatic strokes visible on a small spray', () => {
    const [spray] = sprays(page, [], [], { count: 10, width: 10 }, 1);
    const svg = drawDecorations([spray], 'light', true);
    const scale = Number(/scale\([^,]+,([^)]+)\)/.exec(svg)?.[1]);
    const widths = [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((match) => Number(match[1]) * scale);
    expect(Math.min(...widths)).toBeGreaterThan(0.75);
    expect(svg).toMatch(/opacity="0\.55"/);
  });

  it('keeps clear of the chart, the lettering and the frame’s ornaments', () => {
    const chart = { x: 120, y: 60, w: 360, h: 280 };
    const corners = [
      { x: 0, y: 360, w: 40, h: 40 },
      { x: 560, y: 360, w: 40, h: 40 },
    ];
    const overlaps = (a: typeof page, b: typeof page) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const placed = autoDecorations(page, [chart], [], corners, cards);
    expect(placed.length).toBeGreaterThan(0);
    for (const d of placed) for (const r of [chart, ...corners]) expect(overlaps(d, r)).toBe(false);
  });

  it('moves the bough to the clear side when a line is close to the other edge', () => {
    const line = { x: 4, y: 0, w: 1, h: page.h };
    const [bough] = autoDecorations(page, [line], [], [], cards);
    expect(bough).toMatchObject({ kind: 'bough', flip: true });
    expect(bough.x + bough.w).toBeCloseTo(page.w);
  });

  it('puts small sprays into several separate gaps on a large tree', () => {
    const wide = { ...page, w: 900 };
    const barriers = [120, 270, 420, 570, 720, 870].map((x) => ({ x, y: 160, w: 40, h: 80 }));
    const occupied = [{ ...wide, h: 160 }, { ...wide, y: 240, h: 160 }, ...barriers];
    const placed = sprays(wide, occupied, [], { count: 150, width: 30 });
    const gaps = placed.map((d) => {
      const x = d.x + d.w / 2;
      expect(d.kind).toBe('spray');
      expect(d.y + d.h / 2).toBeGreaterThan(160);
      expect(d.y + d.h / 2).toBeLessThan(240);
      expect(barriers.every((b) => x < b.x || x > b.x + b.w)).toBe(true);
      return barriers.filter((b) => x > b.x).length;
    });
    expect([...gaps].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('falls back to sprays when nothing fits along the border', () => {
    const hole = { x: 220, y: 120, w: 160, h: 160 };
    const around = [
      { ...page, h: hole.y },
      { ...page, y: hole.y + hole.h, h: page.h - hole.y - hole.h },
      { x: 0, y: 0, w: hole.x, h: page.h },
      { x: hole.x + hole.w, y: 0, w: page.w - hole.x - hole.w, h: page.h },
    ];
    const placed = autoDecorations(page, around, [], [], cards);
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.every((d) => d.kind === 'spray' && !d.rooted)).toBe(true);
  });

  it('omits all decoration when cards and lines occupy the page', () => {
    expect(autoDecorations(page, [page], [], [], cards)).toEqual([]);
  });

  it('keeps ornaments placed by hand as shares of the page, and stands those on the border on it', () => {
    const border = { x: 20, y: 20, w: 560, h: 360 };
    const [sprig, bough] = placeDecorations(
      [
        { kind: 'sprig', x: 0.3, y: 0.1, size: 0.25, rooted: true },
        { kind: 'bough', x: 0.5, y: 0.2, size: 0.5, rooted: true, flip: true },
      ],
      { w: 600, h: 400 },
      border,
    );
    expect(sprig.h).toBeCloseTo(100);
    expect(sprig.x).toBeCloseTo(180);
    expect(sprig.y + sprig.h).toBeCloseTo(380);
    expect(bough.x + bough.w).toBeCloseTo(580);
    expect(decorationPlaces([sprig], { w: 600, h: 400 })[0]).toMatchObject({ kind: 'sprig', size: 0.25, rooted: true });
  });

  it('draws a meadow wider with more flowers, as tall as ever, and keeps how much wider', () => {
    const border = { x: 0, y: 0, w: 600, h: 400 };
    const [narrow, wide] = placeDecorations(
      [
        { kind: 'meadow', x: 0, y: 0.5, size: 0.2 },
        { kind: 'meadow', x: 0, y: 0.5, size: 0.2, stretch: 2.5 },
      ],
      { w: 600, h: 400 },
      border,
    );
    expect(wide.h).toBeCloseTo(narrow.h);
    expect(wide.w).toBeCloseTo(narrow.w * 2.5);
    const flowers = (svg: string) => (svg.match(/A2,2 0 1 0/g) ?? []).length;
    expect(flowers(drawDecorations([wide]))).toBeGreaterThan(flowers(drawDecorations([narrow])) * 2);
    expect(decorationPlaces([wide], { w: 600, h: 400 })[0].stretch).toBeCloseTo(2.5);
    // A drawing that cannot be drawn wider keeps its shape.
    const [sprig] = placeDecorations([{ kind: 'sprig', x: 0, y: 0, size: 0.2, stretch: 3 }], { w: 600, h: 400 }, border);
    expect(sprig.w / sprig.h).toBeCloseTo(160 / 180);
  });

  it('adds distinct floral variants that generate more stems at a larger width', () => {
    for (const kind of ['meadow', 'vine', 'garland'] as const) {
      const variants = VARIANTS[kind];
      expect(variants.length).toBeGreaterThan(3);
      expect(new Set(variants.map((motif) => motif.draw())).size).toBe(variants.length);
      for (const motif of variants.slice(3)) {
        const original = motif.draw(motif.w);
        const wider = motif.draw(motif.w * 2.5);
        expect(motif.stretches).toBe(true);
        expect(wider.length).toBeGreaterThan(original.length * 1.5);
        expect(wider).not.toMatch(/NaN|Infinity/);
      }
    }
  });

  it('grows every drawing out of a side of the border', () => {
    for (const kind of LEGACY_DECORATION_KINDS) expect(MOTIFS[kind].root).not.toBeNull();
  });

  it('hangs a garland from the top of the border', () => {
    const border = { x: 20, y: 20, w: 560, h: 360 };
    const [garland] = placeDecorations([{ kind: 'garland', x: 0.3, y: 0.5, size: 0.2, rooted: true }], { w: 600, h: 400 }, border);
    expect(garland.y).toBeCloseTo(20);
  });

  it('draws the ornaments lighter by default, heavier and darker when asked', () => {
    const list = [{ kind: 'sprig' as const, x: 0, y: 0, w: 160, h: 180, flip: false, rooted: true }];
    const widths = (svg: string) => [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
    const opacity = (svg: string) => Number(/class="pp-decoration"[^>]*opacity="([\d.]+)"/.exec(svg)?.[1]);
    const light = drawDecorations(list);
    const strong = drawDecorations(list, 'strong');
    expect(widths(light)[0]).toBeLessThan(widths(strong)[0]);
    expect(opacity(light)).toBeLessThan(opacity(strong));
  });

  it('keeps an ornament placed by hand inside the border, off the edge of the paper', () => {
    const border = { x: 20, y: 20, w: 560, h: 360 };
    const [bough] = placeDecorations([{ kind: 'bough', x: 0.8, y: 0, size: 0.5, rooted: true, flip: true }], { w: 600, h: 400 }, border);
    expect(bough.y).toBeCloseTo(20);
    expect(bough.x + bough.w).toBeCloseTo(580);
  });

  it('fits a wide ornament to a narrow page and keeps its proportions and border contact', () => {
    const border = { x: 20, y: 20, w: 160, h: 360 };
    const [trail] = placeDecorations([{ kind: 'trail', x: 0, y: 0, size: 0.5, rooted: true }], { w: 200, h: 400 }, border);
    expect(trail.w).toBeCloseTo(border.w);
    expect(trail.w / trail.h).toBeCloseTo(MOTIFS.trail.w / MOTIFS.trail.h);
    expect(trail.y + trail.h).toBeCloseTo(border.y + border.h);
  });

  it('draws line work only, mirrored where asked, each marked with its place in the list', () => {
    const svg = drawDecorations([
      { kind: 'trail', x: 10, y: 20, w: 274, h: 66, flip: true, rooted: true },
      { kind: 'sprig', x: 0, y: 0, w: 160, h: 180, flip: false, rooted: true },
    ]);
    expect(svg).toContain('data-decoration="0" data-kind="trail" transform="translate(284,20) scale(-1,1)"');
    expect(svg).toContain('data-decoration="1" data-kind="sprig"');
    expect(svg).not.toMatch(/<image|<rect/);
  });
});
