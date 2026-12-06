import { describe, expect, it } from 'vitest';
import { SnapCard, snapCard, stretchesOf } from './card-snap';

const card = (id: string, x: number, y: number, w = 100, h = 40): SnapCard => ({ id, x, y, w, h });

describe('snapCard', () => {
  it('stays where it is with nothing within reach', () => {
    const s = snapCard({ x: 500, y: 500, w: 100, h: 40 }, [card('a', 0, 0)], { reach: 8 });
    expect(s).toMatchObject({ x: 500, y: 500, pulledX: false, pulledY: false, lines: [], gaps: [] });
  });

  it('lines up with the left edge, the right edge and the middle of a card above', () => {
    const above = [card('a', 0, 0, 120)];
    expect(snapCard({ x: 4, y: 200, w: 100, h: 40 }, above, { reach: 8 }).x).toBe(0);
    expect(snapCard({ x: 23, y: 200, w: 100, h: 40 }, above, { reach: 8 }).x).toBe(20);
    expect(snapCard({ x: 13, y: 200, w: 100, h: 40 }, above, { reach: 4 }).x).toBe(10);
  });

  it('stands level with a card in its row', () => {
    const s = snapCard({ x: 300, y: 5, w: 100, h: 40 }, [card('a', 0, 0)], { reach: 8 });
    expect(s.y).toBe(0);
    expect(s.lines).toEqual([{ x1: 0, y1: 20, x2: 400, y2: 20 }]);
  });

  it('keeps the layout gap from the card beside it, and measures it', () => {
    const s = snapCard({ x: 125, y: 0, w: 100, h: 40 }, [card('a', 0, 0)], { reach: 8, gapFor: () => 20 });
    expect(s.x).toBe(120);
    expect(s.gaps).toContainEqual({ x1: 100, y1: 20, x2: 120, y2: 20, width: 20 });
  });

  it('keeps a gap as wide as one already between two cards in a row', () => {
    const row = [card('a', 0, 0), card('b', 130, 0)];
    const s = snapCard({ x: 265, y: 0, w: 100, h: 40 }, row, { reach: 8 });
    expect(s.x).toBe(260);
    expect(s.gaps.map((g) => g.width)).toEqual([30, 30]);
  });

  it('goes into the middle of the room between two cards', () => {
    const row = [card('a', 0, 0), card('b', 300, 0)];
    const s = snapCard({ x: 147, y: 0, w: 100, h: 40 }, row, { reach: 6 });
    expect(s.x).toBe(150);
    expect(s.gaps.map((g) => g.width)).toEqual([50, 50]);
  });

  it('puts its middle on an upright line that comes down to it', () => {
    const s = snapCard({ x: 147, y: 100, w: 100, h: 40 }, [], { reach: 8, lines: [{ x1: 200, y1: 0, x2: 200, y2: 90 }] });
    expect(s.x).toBe(150);
    expect(s.lines).toEqual([{ x1: 200, y1: 0, x2: 200, y2: 140 }]);
  });

  it('leaves a line far away alone', () => {
    const s = snapCard({ x: 147, y: 1000, w: 100, h: 40 }, [], { reach: 8, lines: [{ x1: 200, y1: 0, x2: 200, y2: 90 }] });
    expect(s.pulledX).toBe(false);
  });

  it('shows only the guide to the nearest of several cards it lines up with', () => {
    const column = [card('far', 0, 0), card('near', 0, 100)];
    const s = snapCard({ x: 3, y: 200, w: 100, h: 40 }, column, { reach: 8 });
    expect(s.x).toBe(0);
    expect(s.lines).toEqual([{ x1: 50, y1: 100, x2: 50, y2: 240 }]);
  });

  it('matches the nearest of several equal gaps and shows only that one', () => {
    const rows = [card('a', 0, 0), card('b', 130, 0), card('c', 0, 300), card('d', 130, 300)];
    const s = snapCard({ x: 263, y: 0, w: 100, h: 40 }, rows, { reach: 8 });
    expect(s.x).toBe(260);
    expect(s.gaps).toHaveLength(2);
    expect(s.gaps[1]).toMatchObject({ x1: 100, x2: 130, y1: 20 });
  });

  it('does not match a gap wider than the card is long', () => {
    const column = [card('a', 0, 0), card('b', 0, 200)];
    const s = snapCard({ x: 300, y: 403, w: 100, h: 40 }, [...column, card('c', 300, 0)], { reach: 8 });
    expect(s.y).toBe(403);
  });

  it('has no usual gap where gapFor gives none', () => {
    const s = snapCard({ x: 125, y: 0, w: 100, h: 40 }, [card('?F1', 0, 0)], { reach: 8, gapFor: () => undefined });
    expect(s.pulledX).toBe(false);
  });
});

describe('stretchesOf', () => {
  it('keeps the upright and level stretches of a line', () => {
    expect(
      stretchesOf([
        [
          { x: 0, y: 0 },
          { x: 0, y: 10 },
          { x: 20, y: 10 },
          { x: 25, y: 30 },
        ],
      ]),
    ).toEqual([
      { x1: 0, y1: 0, x2: 0, y2: 10 },
      { x1: 0, y1: 10, x2: 20, y2: 10 },
    ]);
  });
});
