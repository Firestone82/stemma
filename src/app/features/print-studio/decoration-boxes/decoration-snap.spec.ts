import { overlap, separate, snapBox } from './decoration-snap';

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

  it('lets ornaments touch when dragged very close to a neighbouring edge', () => {
    const other = { x: 0.2, y: 0.2, w: 0.1, h: 0.1 };
    const s = snapBox({ x: 0.305, y: 0.25, w: 0.1, h: 0.1 }, [other], { ...opts, gap: { x: 0.008, y: 0.008 } });
    expect(s.x).toBeCloseTo(other.x + other.w);
    expect(s.gaps).toHaveLength(0);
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

describe('separate', () => {
  const area = { x: 0, y: 0, w: 1, h: 1 };

  it('leaves a box clear of the others where it is', () => {
    expect(separate({ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1 }], area, { x: true, y: true })).toEqual({ x: 0.5, y: 0.5 });
  });

  it('pushes a box over another up against its nearer side', () => {
    const other = { x: 0.4, y: 0.4, w: 0.2, h: 0.2 };
    const at = separate({ x: 0.55, y: 0.45, w: 0.1, h: 0.1 }, [other], area, { x: true, y: true });
    expect(at.x).toBeCloseTo(0.6);
    expect(at.y).toBeCloseTo(0.45);
    expect(overlap({ ...at, w: 0.1, h: 0.1 }, other)).toBe(false);
  });

  it('moves one standing on the foot only along it, past both neighbours if it must', () => {
    const left = { x: 0.3, y: 0.8, w: 0.2, h: 0.2 };
    const right = { x: 0.5, y: 0.8, w: 0.1, h: 0.2 };
    const at = separate({ x: 0.42, y: 0.85, w: 0.1, h: 0.15 }, [left, right], area, { x: true, y: false });
    expect(at.y).toBeCloseTo(0.85);
    expect(at.x).toBeCloseTo(0.6);
  });
});
