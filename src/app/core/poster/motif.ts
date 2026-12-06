import { DecorationInk } from '../model/types';

/** How much heavier and darker each strength draws the ornaments than the motifs below (which are as strong as they go). */
export const INK: Readonly<Record<DecorationInk, { stroke: number; opacity: number }>> = {
  light: { stroke: 0.68, opacity: 0.7 },
  medium: { stroke: 0.84, opacity: 0.85 },
  strong: { stroke: 1, opacity: 1 },
};

/** Where on the page a drawing goes: grown from the left side (mirrored, the right), the foot, the top; or anywhere. */
export type MotifRoot = 'left' | 'bottom' | 'top' | null;

/**
 * A drawing a page can be decorated with, in its own units: how big it is, and the side of it that grows out of
 * the border (its stems start right on that edge of the box), if any.
 */
export interface Motif {
  w: number;
  h: number;
  /** Drawn as it is (not mirrored), the side it grows from. */
  root: MotifRoot;
  opacity: number;
  /**
   * Whether it can be drawn wider without growing taller (a meadow gets more flowers, a garland more swags): the
   * width it is drawn at, in its own units, is then handed to `draw`.
   */
  stretches?: boolean;
  /**
   * Drawn to the page's measure: a unit of the drawing is a thousandth of the page's shorter side when it is drawn
   * at its own size, and its lines keep about the same weight on the page whatever size it is drawn at, so that
   * ornaments of every size on one page are drawn with the same pen.
   */
  measured?: boolean;
  draw(width?: number): string;
}
