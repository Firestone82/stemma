import { snapBox } from './decoration-snap';

describe('lining an ornament up while it is moved', () => {
  const opts = { reach: { x: 0.02, y: 0.02 }, gap: { x: 0.05, y: 0.05 }, mm: { w: 400, h: 300 } };

  it('pulls it into line with the edge of a box near it, and shows the line', () => {
    const other = { x: 0.2, y: 0.2, w: 0.1, h: 0.1 };
    const s = snapBox({ x: 0.21, y: 0.6, w: 0.1, h: 0.1 }, [other], opts);
    expect(s.x).toBeCloseTo(0.2);
    expect(s.lines.some((l) => Math.abs(l.x1 - 0.2) < 1e-9 && l.x1 === l.x2 && l.y1 === 0.2 && Math.abs(l.y2 - 0.7) < 1e-9)).toBe(true);
  });

  it('keeps the usual gap from a box beside it, measured in millimetres', () => {
    const other = { x: 0.2, y: 0.2, w: 0.1, h: 0.1 };
    const s = snapBox({ x: 0.36, y: 0.25, w: 0.1, h: 0.1 }, [other], opts);
    expect(s.x).toBeCloseTo(0.35);
    expect(s.gaps[0].mm).toBe(20);
    expect(s.gaps[0].x1).toBeCloseTo(0.3);
    expect(s.gaps[0].x2).toBeCloseTo(0.35);
  });

  it('matches a gap already between two boxes, and shows both', () => {
    const a = { x: 0.1, y: 0.5, w: 0.1, h: 0.1 };
    const b = { x: 0.28, y: 0.5, w: 0.1, h: 0.1 };
    const s = snapBox({ x: 0.47, y: 0.5, w: 0.1, h: 0.1 }, [a, b], opts);
    expect(s.x).toBeCloseTo(0.46);
    expect(s.gaps.map((g) => g.mm)).toEqual([32, 32]);
  });

  it('leaves a box far from everything where it is', () => {
    const s = snapBox({ x: 0.7, y: 0.7, w: 0.1, h: 0.1 }, [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1 }], opts);
    expect(s).toEqual({ x: 0.7, y: 0.7, lines: [], gaps: [] });
  });
});
