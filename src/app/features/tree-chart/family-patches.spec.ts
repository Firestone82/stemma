import { familyBackgrounds, familyPatches, paintBackgrounds } from './family-patches';

const card = (x: number, y: number) => ({ x, y, w: 200, h: 60 });

describe('family backgrounds', () => {
  it('joins neighbours into one rectangle when their padding touches', () => {
    expect(familyPatches([card(0, 0), card(216, 0), card(432, 0)], 8)).toEqual([{ x: -8, y: -8, w: 648, h: 76 }]);
  });

  it('hugs a row with one card and leaves empty corners beside offset rows unpainted', () => {
    const cards = [card(0, 0), card(216, 0), card(216, 100), card(432, 100)];
    const painted = paintBackgrounds(
      familyBackgrounds(
        cards,
        cards.map(() => ['a']),
        8,
      ),
    );
    expect(painted.map((p) => p.box)).toEqual([
      { x: -8, y: -8, w: 432, h: 76 },
      { x: 208, y: 92, w: 432, h: 76 },
    ]);
  });

  it('keeps a wide gap between cards of the same family', () => {
    expect(familyPatches([card(0, 0), card(300, 0)], 8)).toEqual([
      { x: -8, y: -8, w: 216, h: 76 },
      { x: 292, y: -8, w: 216, h: 76 },
    ]);
  });

  it('draws one striped rectangle for a card in two families', () => {
    expect(paintBackgrounds(familyBackgrounds([card(0, 0), card(230, 0)], [['a', 'b'], []], 8))).toEqual([
      { tincture: 'a', with: 'b', box: { x: -8, y: -8, w: 216, h: 76 } },
    ]);
  });
});
