import { ChronicleDecorationKind } from '../model/types';
import { Curve, LEAF, LeafShape, Pt, Sketch, polar, random } from './botany';
import { Motif } from './motif';

/*
 * The ornaments of the chronicle set (December 2026): fine botanical drawings for the open places about the tree,
 * in four groups. From a side of the page: a branching bough, climbing ivy, a briar. From its foot: a meadow of
 * wild flowers, ferns, a small shoot for a narrow gap. From its top: a garland on one sagging line, a weeping
 * branch. Anywhere: a half wreath of laurel, a posy. Every drawing is in the page's measure (Motif.measured): one
 * unit is a thousandth of the page's shorter side at its own size. The stems of those that grow from a side start
 * right on that edge of their box, so on the page they touch the border.
 */

type Variant = 0 | 1 | 2;

const motif = (w: number, h: number, root: Motif['root'], draw: (width: number) => string, stretches = false): Motif => ({
  w,
  h,
  root,
  opacity: 0.66,
  measured: true,
  stretches,
  draw: (width = w) => draw(width),
});

/** A rose leaf: leaflets by pairs up a stalk from `at`, one at its tip. */
function pinnate(s: Sketch, at: Pt, deg: number, len: number, bend = 0, pairs = 2): void {
  const c = s.stem([at, polar(polar(at, len * 0.5, deg), len * bend, deg + 90), polar(at, len, deg + bend * 30)], 'fine');
  for (let i = 0; i < pairs; i++) {
    const t = 0.32 + (0.58 * i) / pairs;
    const q = c.at(t);
    s.leaf(q, q.deg - 58, len * 0.36, LEAF.elliptic, 0.08);
    s.leaf(q, q.deg + 58, len * 0.36, LEAF.elliptic, -0.08);
  }
  const end = c.at(1);
  s.leaf(end, end.deg, len * 0.4, LEAF.elliptic);
}

/** Small hooked thorns along a cane. */
function thorns(s: Sketch, c: Curve, count: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const at = c.at(0.1 + (0.8 * i) / count + 0.03);
    const side = i % 2 ? 1 : -1;
    const tip = polar(at, size, at.deg + side * 120);
    s.add('fine', `M${pt(polar(at, size * 0.5, at.deg))}L${pt(tip)}L${pt(polar(at, size * 0.5, at.deg + 180))}`);
  }
}

const pt = (q: Pt) => `${Math.round(q.x * 100) / 100},${Math.round(q.y * 100) / 100}`;

// ——— From a side of the page ———

/** A branch growing in from the side and spreading into a fan of shoots of different lengths. */
function branch(v: Variant): Motif {
  return motif(250, 360, 'left', () => {
    const s = new Sketch();
    const shape: LeafShape = v === 1 ? LEAF.lance : v === 2 ? LEAF.elliptic : LEAF.ovate;
    const size = v === 2 ? 0.86 : 1;
    const main = s.stem([
      { x: 0, y: 268 },
      { x: 34, y: 254 },
      { x: 78, y: 224 },
      { x: 116, y: 180 },
      { x: 142, y: 126 },
      { x: 154, y: 76 },
      { x: 156, y: 36 },
    ]);
    const shoots: { t: number; pts: Pt[]; leaves: number; len: number; twig?: Pt[] }[] = [
      {
        t: 0.17,
        pts: [
          { x: 74, y: 274 },
          { x: 124, y: 294 },
          { x: 172, y: 302 },
          { x: 212, y: 296 },
        ],
        leaves: 3,
        len: 34,
        twig: [
          { x: 150, y: 278 },
          { x: 166, y: 256 },
        ],
      },
      {
        t: 0.36,
        pts: [
          { x: 128, y: 214 },
          { x: 176, y: 204 },
          { x: 214, y: 182 },
        ],
        leaves: 3,
        len: 33,
        twig: [
          { x: 164, y: 186 },
          { x: 170, y: 162 },
        ],
      },
      {
        t: 0.56,
        pts: [
          { x: 168, y: 142 },
          { x: 194, y: 114 },
          { x: 208, y: 80 },
        ],
        leaves: 2,
        len: 30,
      },
      {
        t: 0.74,
        pts: [
          { x: 128, y: 82 },
          { x: 108, y: 62 },
          { x: 98, y: 40 },
        ],
        leaves: 2,
        len: 26,
      },
      {
        t: 0.07,
        pts: [
          { x: 30, y: 228 },
          { x: 28, y: 200 },
        ],
        leaves: 1,
        len: 24,
      },
    ];
    const leafy = (c: Curve, count: number, len: number, side: number, tip: boolean) =>
      s.leaves(c, {
        from: 0.3,
        to: 0.82,
        count,
        len: (t) => len * size * (1.08 - t * 0.3),
        spread: 46,
        shape,
        stalk: 3,
        side,
        tip: tip ? len * size * 0.82 : undefined,
      });
    for (const [i, shoot] of shoots.entries()) {
      const c = s.stem([main.at(shoot.t), ...shoot.pts], 'shoot');
      const plain = v === 0 || i >= 3;
      leafy(c, shoot.leaves, shoot.len, i % 2 ? 1 : -1, plain);
      if (shoot.twig) {
        const twig = s.stem([c.at(0.5), ...shoot.twig], 'shoot');
        leafy(twig, 1, shoot.len * 0.8, 1, true);
      }
      const end = c.at(1);
      if (v === 1 && !plain) s.berries(end, end.deg, 5.2, 5, 12);
      if (v === 2 && !plain) {
        s.floret(polar(end, 12, end.deg), 13, i * 20);
        const at = c.at(0.62);
        const bud = polar(at, 8, at.deg - 70);
        s.add('fine', `M${pt(at)}L${pt(bud)}`);
        s.bud(bud, at.deg - 70, 11);
      }
    }
    leafy(main, 2, 36, 1, v !== 2);
    const top = main.at(1);
    if (v === 2) s.floret(polar(top, 13, top.deg), 14, 8);
    return s.svg();
  });
}

/** Ivy climbing up the side of the page, a long runner and a short one reaching out, aerial roots on the border side. */
function climber(v: Variant): Motif {
  return motif(160, 420, 'left', () => {
    const s = new Sketch();
    const kind = v === 0 ? 'ivy' : v === 1 ? 'ivy3' : 'heart';
    const main = s.stem([
      { x: 0, y: 410 },
      { x: 28, y: 398 },
      { x: 48, y: 368 },
      { x: 50, y: 328 },
      { x: 44, y: 288 },
      { x: 52, y: 246 },
      { x: 64, y: 206 },
      { x: 60, y: 166 },
      { x: 66, y: 122 },
      { x: 78, y: 82 },
      { x: 80, y: 46 },
      { x: 72, y: 18 },
    ]);
    const runners = [
      {
        t: 0.3,
        pts: [
          { x: 82, y: 300 },
          { x: 110, y: 290 },
          { x: 128, y: 266 },
          { x: 134, y: 238 },
        ],
        leaves: 3,
        curl: 1 as const,
      },
      {
        t: 0.6,
        pts: [
          { x: 96, y: 172 },
          { x: 122, y: 154 },
          { x: 136, y: 128 },
        ],
        leaves: 2,
        curl: -1 as const,
      },
      {
        t: 0.84,
        pts: [
          { x: 58, y: 64 },
          { x: 44, y: 44 },
        ],
        leaves: 1,
        curl: -1 as const,
      },
    ];
    // Leaves by turns up the main stem, larger lower down, facing out from the wall.
    const count = 9;
    for (let i = 0; i < count; i++) {
      const t = 0.1 + (0.82 * i) / count;
      const at = main.at(t);
      const side = i % 2 ? 1 : -1;
      const len = 34 - t * 14;
      // Those on the border's side turn up, clear of it; the others face out across the page.
      s.lobed(at, side > 0 ? at.deg + 74 : -128, len, kind, side > 0 ? 9 : 7);
    }
    for (const r of runners) {
      const c = s.stem([main.at(r.t), ...r.pts], 'shoot');
      for (let i = 0; i < r.leaves; i++) {
        const at = c.at(0.3 + (0.55 * i) / Math.max(1, r.leaves - 1));
        const side = i % 2 ? -1 : 1;
        s.lobed(at, at.deg + side * 70, 24 - i * 3, kind, 7);
      }
      const end = c.at(1);
      if (v === 1 && r.t < 0.7) s.berries(end, end.deg, 3.6, 5, 9);
      else if (v === 2 && r.t < 0.7) s.bell(end, end.deg - 20 * r.curl, 22);
      else s.curl(end, end.deg, 7, r.curl, 'fine');
    }
    // Aerial roots holding to the border side.
    for (const t of [0.04, 0.2, 0.38, 0.52]) {
      const at = main.at(t);
      s.add('fine', `M${pt(at)}l-7,3M${pt(at)}l-8,-3M${pt(at)}l-5,7`);
    }
    const top = main.at(1);
    s.lobed(top, top.deg, 16, kind, 3);
    return s.svg();
  });
}

/** A wild rose cane arching out of the side of the page and bending back down, a second cane rising beside it. */
function briar(v: Variant): Motif {
  return motif(300, 230, 'left', () => {
    const s = new Sketch();
    const main = s.stem([
      { x: 0, y: 212 },
      { x: 40, y: 178 },
      { x: 92, y: 128 },
      { x: 150, y: 92 },
      { x: 206, y: 80 },
      { x: 246, y: 96 },
      { x: 262, y: 128 },
      { x: 262, y: 160 },
    ]);
    const second = s.stem([main.at(0.2), { x: 84, y: 98 }, { x: 102, y: 64 }, { x: 124, y: 36 }], 'shoot');
    const third = s.stem([main.at(0.6), { x: 200, y: 112 }, { x: 214, y: 140 }, { x: 212, y: 164 }], 'shoot');
    thorns(s, main, 9, 5);
    thorns(s, second, 3, 4);
    for (const [i, t] of [0.12, 0.3, 0.44, 0.58, 0.74, 0.86].entries()) {
      const at = main.at(t);
      const side = i % 2 ? 1 : -1;
      pinnate(s, at, at.deg + side * 58, 48 - t * 12, side * 0.12);
    }
    for (const c of [second, third]) {
      const at = c.at(0.45);
      pinnate(s, at, at.deg + 56, 36, -0.1);
    }
    const ends = [main.at(1), second.at(1), third.at(1)];
    for (const [i, end] of ends.entries()) {
      const r = i === 0 ? 21 : 16;
      if (v === 0) {
        if (i === 2) s.bud(end, end.deg, 13);
        else s.rose(polar(end, r * 0.95, end.deg), r, i * 14);
      } else if (v === 1) {
        s.hip(end, end.deg, 19);
        s.hip(end, end.deg - 40, 15);
        if (i !== 2) s.hip(end, end.deg + 40, 15);
      } else {
        s.bramble(end, end.deg, 9);
        if (i !== 2) {
          const at = polar(end, 4, end.deg + 180);
          const stalkEnd = polar(at, 14, end.deg - 70);
          s.add('fine', `M${pt(at)}L${pt(stalkEnd)}`);
          s.floret(polar(stalkEnd, 10, end.deg - 70), 11, 10);
        }
      }
    }
    return s.svg();
  });
}

// ——— From the foot of the page ———

type Plant = (s: Sketch, foot: Pt, height: number, lean: number, r: () => number) => void;

/** A stalk from the foot `foot` up `height`, leaning `lean` degrees, gently bowed. */
function stalk(s: Sketch, foot: Pt, height: number, lean: number, weight: 'stem' | 'shoot' = 'shoot'): Curve {
  const top = polar(foot, height, -90 + lean);
  const mid = polar(foot, height * 0.55, -90 + lean * 0.45);
  return s.stem([foot, { x: (foot.x + mid.x) / 2, y: foot.y - height * 0.25 }, mid, top], weight);
}

const daisyPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 9, lean);
  s.leaves(c, { from: 0.16, to: 0.4, count: 2, len: () => 18 + r() * 5, spread: 36, shape: LEAF.lance, side: r() < 0.5 ? 1 : -1 });
  const top = c.at(1);
  s.daisy(polar(top, 1, top.deg), 11, 14, r() * 20);
};

const bellPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 4, lean);
  s.leaves(c, { from: 0.12, to: 0.4, count: 2, len: () => 15, spread: 28, shape: LEAF.narrow, side: r() < 0.5 ? 1 : -1 });
  const side = lean >= 0 ? 1 : -1;
  for (const [i, t] of [0.62, 0.8].entries()) {
    const at = c.at(t);
    const tip = polar(at, 9, at.deg + side * (i ? -70 : 70));
    s.add('fine', `M${pt(at)}Q${pt(polar(at, 7, at.deg + side * (i ? -40 : 40)))} ${pt(tip)}`);
    s.bell(tip, 90 + side * (i ? -18 : 18), 13);
  }
  const end = c.at(1);
  s.bud(end, end.deg, 9);
};

const yarrowPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 12, lean);
  s.leaves(c, { from: 0.2, to: 0.45, count: 2, len: () => 17, spread: 36, shape: LEAF.lance, side: r() < 0.5 ? 1 : -1 });
  const top = c.at(1);
  s.umbel(top, 12, 9, top.deg);
};

const grassPlant: Plant = (s, foot, height, lean, r) => {
  const top = s.blade(foot, height - 4, lean, 'shoot');
  // Spikelets by turns down the top of the stalk.
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    const at = polar(top, i * 6, 90 + lean);
    const a = -90 + lean + side * (26 + r() * 10);
    const tip = polar(at, 5, a);
    s.add('fine', `M${pt(at)}L${pt(tip)}`);
    s.petal(tip, a, 6 - i * 0.4, LEAF.elliptic);
  }
  s.petal(top, -90 + lean, 6, LEAF.elliptic);
  s.blade({ x: foot.x + 3, y: foot.y }, height * 0.42, lean + 20, 'fine');
};

const budPlant: Plant = (s, foot, height, lean) => {
  const c = stalk(s, foot, height - 12, lean);
  s.leaves(c, { from: 0.2, to: 0.5, count: 2, len: () => 13, spread: 36, shape: LEAF.lance, side: -1 });
  const top = c.at(1);
  s.bud(top, top.deg, 13);
};

const cornflowerPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 15, lean);
  s.leaves(c, { from: 0.16, to: 0.5, count: 3, len: () => 18, spread: 22, shape: LEAF.narrow, side: r() < 0.5 ? 1 : -1 });
  const top = c.at(1);
  s.cornflower(top, top.deg, 9);
};

const poppyPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 20, lean);
  const side = lean >= 0 ? 1 : -1;
  const at = c.at(0.4);
  const nod = s.stem([at, polar(at, 22, at.deg + side * 34), polar(at, 32, at.deg + side * 70)], 'fine');
  const nodEnd = nod.at(1);
  s.bud(nodEnd, nodEnd.deg, 10);
  s.leaves(c, { from: 0.12, to: 0.24, count: 1, len: () => 16, spread: 40, shape: LEAF.lance, side: -side });
  const top = c.at(1);
  s.cup(top, top.deg + (r() - 0.5) * 10, 20);
};

const earPlant: Plant = (s, foot, height, lean) => {
  const top = s.blade(foot, height - 30, lean, 'shoot');
  s.ear(top, -90 + lean * 1.4, 30);
  s.blade(foot, height * 0.45, lean - 26, 'fine');
};

const forgetPlant: Plant = (s, foot, height, lean, r) => {
  const c = stalk(s, foot, height - 8, lean);
  s.leaves(c, { from: 0.15, to: 0.35, count: 2, len: () => 13, spread: 40, shape: LEAF.elliptic, side: 1 });
  for (const [i, t] of [0.6, 0.78, 1].entries()) {
    const at = c.at(t);
    const side = i % 2 ? 1 : -1;
    const end = i === 2 ? at : polar(at, 9, at.deg + side * 50);
    if (i !== 2) s.add('fine', `M${pt(at)}L${pt(end)}`);
    s.floret(polar(end, 4, -90), 5, r() * 60);
  }
};

const cloverPlant: Plant = (s, foot, height, lean) => {
  const c = stalk(s, foot, height - 12, lean, 'shoot');
  const top = c.at(1);
  // A round head of small upturned florets.
  for (let k = 0; k < 5; k++) s.petal(polar(top, 1, top.deg), top.deg + (k - 2) * 34, 12 - Math.abs(k - 2) * 1.4, LEAF.elliptic);
  const at = c.at(0.32);
  const leafAt = polar(at, 16, at.deg - 50);
  s.add('fine', `M${pt(at)}L${pt(leafAt)}`);
  for (const a of [-150, -90, -30]) s.leaf(leafAt, a, 9, LEAF.round, 0, 0, true);
};

/** Grass at the foot: two short blades curving apart. */
const tuft = (s: Sketch, foot: Pt, height: number, r: () => number) => {
  for (const side of [-1, 1]) s.blade({ x: foot.x + side * 2, y: foot.y }, height * (0.5 + r() * 0.3), side * (34 + r() * 14), 'shoot');
};

const MEADOWS: Readonly<Record<Variant, readonly Plant[]>> = {
  0: [daisyPlant, bellPlant, grassPlant, yarrowPlant, daisyPlant, budPlant],
  1: [cornflowerPlant, earPlant, poppyPlant, grassPlant, cornflowerPlant, earPlant],
  2: [forgetPlant, cloverPlant, daisyPlant, grassPlant, forgetPlant, budPlant],
};

/**
 * A band of meadow flowers along the foot of the page: plants of several kinds, each its own height and lean, the
 * band higher in places and lower towards its ends. Drawn wider, more plants grow, spaced and sized afresh, so a
 * wide meadow does not repeat itself.
 */
function wildflowers(v: Variant): Motif {
  const h = 150;
  return motif(
    360,
    h,
    'bottom',
    (width) => {
      const s = new Sketch();
      const r = random(17 + v * 101 + Math.round(width));
      const kinds = MEADOWS[v];
      const plants: { x: number; plant: Plant }[] = [];
      let last = -1;
      for (let x = 16 + r() * 6; x < width - 14; x += 24 + r() * 20) {
        let k = Math.floor(r() * kinds.length);
        if (k === last) k = (k + 1) % kinds.length;
        last = k;
        plants.push({ x, plant: kinds[k] });
      }
      for (const { x, plant } of plants) {
        // Taller and lower stretches along the band, lower towards its ends; every plant a little different.
        const wave = 0.64 + 0.2 * Math.sin(x / 47 + 1.1 + v) + 0.14 * Math.sin(x / 19.3 + 2);
        const end = Math.min(1, (Math.min(x, width - x) + 14) / (0.2 * Math.min(width, 320)));
        const height = Math.min(h - 12, h * wave * (0.5 + 0.5 * Math.sqrt(end)) * (0.88 + r() * 0.2));
        // Leaning in at the ends of the band, so that nothing reaches past them.
        let lean = (r() - 0.5) * 26;
        const reach = Math.sin((lean * Math.PI) / 180) * height;
        if (x + reach < 24 || x < 30) lean = Math.abs(lean);
        if (x + reach > width - 24 || x > width - 30) lean = -Math.abs(lean);
        plant(s, { x, y: h }, Math.max(34, height), lean, r);
        const grass = x + 9 + r() * 6;
        if (r() < 0.55 && grass < width - 12) tuft(s, { x: grass, y: h }, 18 + r() * 16, r);
      }
      return s.svg();
    },
    true,
  );
}

/**
 * Ferns rising from the foot of the page in clumps, fronds of several heights arching apart, a young frond still
 * curled. Drawn wider, there are more clumps, each set a little differently.
 */
function bracken(v: Variant): Motif {
  const h = 240;
  const shape = v === 1 ? 'lobed' : v === 2 ? 'divided' : 'pinna';
  return motif(
    300,
    h,
    'bottom',
    (width) => {
      const s = new Sketch();
      const r = random(5 + v * 31 + Math.round(width));
      const clumps = Math.max(1, Math.round(width / 250));
      const each = width / clumps;
      for (let g = 0; g < clumps; g++) {
        const cx = each * (g + 0.5) + (r() - 0.5) * each * 0.12;
        // Each clump its own size; on a wide band, now and then a lone frond between two clumps.
        const tall = h * (g % 2 ? 0.8 : 0.97) * (0.88 + r() * 0.12);
        // The middle frond nearly upright, its tip bowing over; the outer ones lower, arching out and down.
        const fronds = [
          { lean: (r() < 0.5 ? -1 : 1) * 0.16, height: tall },
          { lean: -1, height: tall * (0.64 + r() * 0.1) },
          { lean: 1, height: tall * (0.7 + r() * 0.1) },
        ];
        for (const { lean, height } of fronds) {
          const foot = { x: cx + lean * 6, y: h };
          const reach = Math.min(each * 0.32, height * 0.56) * lean;
          const c = s.stem(
            [
              foot,
              { x: foot.x + reach * 0.16, y: h - height * 0.3 },
              { x: foot.x + reach * 0.5, y: h - height * 0.7 },
              { x: foot.x + reach * 0.82, y: h - height * 0.96 },
              { x: foot.x + reach + Math.sign(lean) * 4, y: h - height * (Math.abs(lean) > 0.5 ? 0.9 : 0.94) },
            ],
            'shoot',
          );
          s.frond(c, Math.min(32, height * (Math.abs(lean) > 0.5 ? 0.13 : 0.15)), { pairs: Math.round(height / (shape === 'divided' ? 22 : 18)), shape });
        }
        // A young frond, still curled.
        const young = { x: cx + (g % 2 ? -1 : 1) * Math.min(each * 0.2, 40), y: h };
        const c = s.stem([young, { x: young.x + 2, y: h - 34 }, { x: young.x - 3, y: h - 62 }], 'shoot');
        const top = c.at(1);
        s.curl(top, top.deg, 9, young.x > cx ? 1 : -1, 'shoot', 1.6);
        tuft(s, { x: cx - 16, y: h }, 26, r);
        if (g < clumps - 1 && r() < 0.6) {
          const x = each * (g + 1) + (r() - 0.5) * 20;
          const lean = r() < 0.5 ? -0.5 : 0.5;
          const height = h * (0.42 + r() * 0.14);
          const c = s.stem(
            [
              { x, y: h },
              { x: x + lean * 10, y: h - height * 0.5 },
              { x: x + lean * 34, y: h - height },
            ],
            'shoot',
          );
          s.frond(c, height * 0.15, { pairs: Math.round(height / 16), shape });
        }
      }
      return s.svg();
    },
    true,
  );
}

/** A slender shoot with a few leaves: a small ornament for a narrow gap at the foot of the page. */
function shoot(v: Variant): Motif {
  return motif(70, 150, 'bottom', () => {
    const s = new Sketch();
    const c = s.stem(
      [
        { x: 34, y: 150 },
        { x: 31, y: 120 },
        { x: 38, y: 86 },
        { x: 33, y: 52 },
        { x: 36, y: v === 2 ? 30 : 22 },
      ],
      'shoot',
    );
    s.leaves(c, { from: 0.14, to: 0.76, count: 4, len: (t) => 22 - t * 8, spread: 44, shape: v === 1 ? LEAF.lance : LEAF.elliptic, stalk: 2 });
    const top = c.at(1);
    if (v === 0) s.bud(top, top.deg, 16);
    else if (v === 1) s.berries(top, top.deg, 4.2, 3, 9);
    else {
      const nod = s.stem([top, polar(top, 10, -60), polar(top, 16, -10)], 'shoot');
      const end = nod.at(1);
      s.bell(end, 80, 18);
    }
    return s.svg();
  });
}

// ——— From the top of the page ———

/**
 * A garland on one sagging line hung from the top of the page: leaves along it converging on its middle, where a
 * flower is tied, and pendants of different lengths hanging from it. Drawn wider, it sags the same and more
 * pendants hang from it, spaced and sized afresh.
 */
function festoon(v: Variant): Motif {
  const h = 140;
  return motif(
    420,
    h,
    'top',
    (width) => {
      const s = new Sketch();
      const r = random(11 + v * 7 + Math.round(width));
      const dip = 62;
      const line = s.stem([
        { x: 0, y: 0 },
        { x: width * 0.05, y: dip * 0.48 },
        { x: width * 0.18, y: dip * 0.86 },
        { x: width * 0.5, y: dip },
        { x: width * 0.82, y: dip * 0.86 },
        { x: width * 0.95, y: dip * 0.48 },
        { x: width, y: 0 },
      ]);
      const shape = v === 1 ? LEAF.elliptic : v === 2 ? LEAF.lance : LEAF.laurel;
      // Leaves along the line on both sides, pointing to its middle, as if bound on from either end.
      const count = Math.round(line.length / 16);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        if (Math.abs(t - 0.5) < 0.035) continue;
        const at = line.at(t);
        const side = i % 2 ? 1 : -1;
        const deg = t < 0.5 ? at.deg : at.deg + 180;
        s.leaf(at, deg + side * (30 + r() * 12), 20 + r() * 6, shape, -side * 0.14);
      }
      // Sprays hanging from it, longer towards the middle, each its own length and sway.
      const hung: number[] = [];
      for (let x = width * 0.11 + r() * 12; x < width * 0.89; x += 40 + r() * 34) if (Math.abs(x - width / 2) > 30) hung.push(x);
      for (const [i, x] of hung.entries()) {
        const at = line.at(x / width);
        const room = h - at.y - 20;
        const middle = 1 - Math.abs(x - width / 2) / (width / 2);
        const len = Math.max(16, room * (0.34 + 0.36 * middle + 0.3 * r()));
        const sway = (r() - 0.5) * 16;
        const c = s.stem([at, { x: at.x + sway * 0.3, y: at.y + len * 0.5 }, { x: at.x + sway, y: at.y + len }], 'shoot');
        const end = c.at(1);
        const leafAt = c.at(0.45 + r() * 0.2);
        s.leaf(leafAt, leafAt.deg - 38, 15, shape, 0.12, 2);
        if (len > 34) s.leaf(c.at(0.25), c.at(0.25).deg + 40, 13, shape, -0.12, 2);
        if (v === 0) {
          if (i % 3 === 1) s.bud(end, end.deg, 14);
          else s.rose(polar(end, 10, end.deg), 11, i * 17);
        } else if (v === 1) s.berries(end, end.deg, 4.6, i % 2 ? 3 : 5, 10);
        else {
          s.bell(end, end.deg - 14, 16);
          if (i % 2 === 0) {
            const q = c.at(0.7);
            const tip = polar(q, 8, q.deg + 60);
            s.add('fine', `M${pt(q)}L${pt(tip)}`);
            s.bell(tip, q.deg + 30, 12);
          }
        }
      }
      // What is tied at the middle.
      const mid = line.at(0.5);
      if (v === 0) {
        s.rose(polar(mid, 8, 90), 17, 0);
        s.leaf(polar(mid, 3, 90), 90 + 64, 20, shape, -0.1);
        s.leaf(polar(mid, 3, 90), 90 - 64, 20, shape, 0.1);
      } else if (v === 1) {
        s.leaf(mid, 90 + 52, 22, shape, -0.1);
        s.leaf(mid, 90 - 52, 22, shape, 0.1);
        s.berries(mid, 90, 5.4, 5, 13);
      } else s.bow({ x: mid.x, y: mid.y + 1 }, 17);
      return s.svg();
    },
    true,
  );
}

/** A branch hanging over from the top of the page, its shoots falling in a curtain of different lengths. */
function weeping(v: Variant): Motif {
  const h = 320;
  return motif(270, h, 'top', () => {
    const s = new Sketch();
    const r = random(3 + v);
    const main = s.stem([
      { x: 34, y: 0 },
      { x: 44, y: 26 },
      { x: 80, y: 48 },
      { x: 132, y: 58 },
      { x: 186, y: 66 },
      { x: 228, y: 86 },
      { x: 250, y: 118 },
      { x: 256, y: 150 },
    ]);
    const hang = [
      [0.16, 0.62],
      [0.3, 0.92],
      [0.43, 0.54],
      [0.56, 0.84],
      [0.69, 0.48],
      [0.82, 0.7],
    ];
    const short = v === 1 ? 0.56 : 1;
    for (const [i, [t, share]] of hang.entries()) {
      const at = main.at(t);
      const len = (h - 6 - at.y) * share * short;
      const sway = (i % 2 ? 1 : -1) * (6 + r() * 6);
      const c = s.stem(
        [at, { x: at.x + 6, y: at.y + len * 0.3 }, { x: at.x + 2 + sway, y: at.y + len * 0.66 }, { x: at.x + sway * 1.4, y: at.y + len }],
        'shoot',
      );
      const end = c.at(1);
      if (v === 0)
        s.leaves(c, { from: 0.12, to: 0.94, count: Math.round(len / 20), len: () => 22 + r() * 4, spread: 24, shape: LEAF.willow, bend: 0.12, tip: 18 });
      else if (v === 1) {
        s.leaves(c, { from: 0.2, to: 0.7, count: 3, len: () => 16, spread: 44, shape: LEAF.elliptic, stalk: 2 });
        raceme(s, end, Math.min(62, h - 4 - end.y), r);
      } else {
        s.leaves(c, { from: 0.16, to: 0.9, count: Math.round(len / 30), len: () => 15, spread: 52, shape: LEAF.ovate, stalk: 4 });
        if (i % 2 === 0) catkin(s, end, 26);
        else s.leaf(end, end.deg, 12, LEAF.ovate);
      }
    }
    if (v === 0) s.leaves(main, { from: 0.12, to: 0.95, count: 7, len: () => 18, spread: 30, shape: LEAF.willow, bend: 0.12, tip: 18 });
    else s.leaves(main, { from: 0.2, to: 0.9, count: 4, len: () => 15, spread: 40, shape: v === 1 ? LEAF.elliptic : LEAF.ovate, stalk: 3 });
    return s.svg();
  });
}

/** A hanging cluster of small flowers (wisteria), from `at` down `len`. */
function raceme(s: Sketch, at: Pt, len: number, r: () => number): void {
  const axis = s.stem([at, { x: at.x + 2, y: at.y + len * 0.5 }, { x: at.x - 1, y: at.y + len }], 'fine');
  const count = Math.max(4, Math.round(len / 5));
  for (let i = 0; i < count; i++) {
    const t = 0.06 + (0.94 * i) / count;
    const q = axis.at(t);
    const side = i % 2 ? 1 : -1;
    const size = 9 * (1 - t * 0.55) + r();
    // A small pea flower: its standard turned up, its keel hanging.
    s.petal(q, 90 + side * 64, size, LEAF.round);
    s.petal(q, 90 + side * 20, size * 0.62, LEAF.elliptic);
  }
}

/** A catkin hanging from `at`, `len` long: overlapping scales down a thin spike. */
function catkin(s: Sketch, at: Pt, len: number): void {
  const count = Math.round(len / 4);
  for (let i = 0; i < count; i++) {
    const q = { x: at.x + Math.sin(i * 0.5) * 1.2, y: at.y + 2 + i * 4 };
    s.add('petal', `M${pt({ x: q.x - 3, y: q.y })}Q${pt({ x: q.x, y: q.y + 5 })} ${pt({ x: q.x + 3, y: q.y })}`);
  }
  s.add('fine', `M${pt(at)}L${pt({ x: at.x, y: at.y + len })}`);
}

// ——— Anywhere on the page ———

/** A half wreath: two branches crossed at their foot, curving up and out, leaves by pairs to their tips. */
function wreath(v: Variant): Motif {
  return motif(240, 150, null, () => {
    const s = new Sketch();
    const arm = (sign: 1 | -1) =>
      s.stem([
        { x: 120 + sign * 10, y: 132 },
        { x: 120 - sign * 34, y: 126 },
        { x: 120 - sign * 70, y: 104 },
        { x: 120 - sign * 92, y: 70 },
        { x: 120 - sign * 96, y: 40 },
        { x: 120 - sign * 86, y: 18 },
      ]);
    for (const sign of [1, -1] as const) {
      const c = arm(sign);
      if (v === 2) {
        for (let i = 0; i < 5; i++) {
          const t = 0.16 + i * 0.17;
          const at = c.at(t);
          const side = (i % 2 ? 1 : -1) * sign;
          s.lobed(at, at.deg + side * 40, 26 - t * 8, 'oak', 3);
          if (i === 1 || i === 3) s.acorn(at, at.deg - side * 70, 16);
        }
        const end = c.at(1);
        s.lobed(end, end.deg, 18, 'oak');
      } else {
        s.leaves(c, {
          from: 0.14,
          to: 0.94,
          count: 6,
          len: (t) => 26 - t * 10,
          spread: 34,
          pairs: true,
          shape: v === 1 ? LEAF.willow : LEAF.laurel,
          bend: 0.1,
          tip: 15,
        });
        if (v === 1)
          for (const t of [0.3, 0.55, 0.78]) {
            const at = c.at(t);
            const side = sign;
            const q = polar(at, 9, at.deg + side * 80);
            s.add('fine', `M${pt(at)}L${pt(q)}`);
            s.add('petal', `M${pt(polar(q, 5, 0))}A5,3.6 0 1 0 ${pt(polar(q, 5, 180))}A5,3.6 0 1 0 ${pt(polar(q, 5, 0))}Z`);
          }
      }
    }
    s.bow({ x: 120, y: 128 }, 11);
    return s.svg();
  });
}

/** A small posy: a few stems tied together, a flower in the middle, buds, leaves and berries about it. */
function posy(v: Variant): Motif {
  return motif(170, 170, null, () => {
    const s = new Sketch();
    const tie = { x: 85, y: 128 };
    const stem = (foot: number, pts: Pt[], weight: 'stem' | 'shoot' = 'shoot') => s.stem([{ x: 85 + foot, y: 166 }, tie, ...pts], weight);
    const middle = stem(
      -1,
      [
        { x: 86, y: 92 },
        { x: 84, y: 54 },
      ],
      'stem',
    );
    const left = stem(3, [
      { x: 64, y: 98 },
      { x: 42, y: 70 },
    ]);
    const right = stem(-4, [
      { x: 108, y: 98 },
      { x: 130, y: 72 },
    ]);
    const lowLeft = stem(5, [
      { x: 56, y: 120 },
      { x: 30, y: 110 },
    ]);
    const lowRight = stem(-6, [
      { x: 116, y: 118 },
      { x: 146, y: 106 },
    ]);
    const top = middle.at(1);
    const l = left.at(1);
    const rt = right.at(1);
    const ll = lowLeft.at(1);
    const lr = lowRight.at(1);
    const leafPair = (c: Curve, t: number, len: number, shape: LeafShape) => {
      const at = c.at(t);
      s.leaf(at, at.deg - 46, len, shape, 0.1, 2);
      s.leaf(at, at.deg + 46, len, shape, -0.1, 2);
    };
    if (v === 0) {
      s.rose(polar(top, 20, top.deg), 21, 6);
      s.bud(l, l.deg, 19);
      s.rose(polar(rt, 14, rt.deg), 14, 30);
      for (const c of [lowLeft, lowRight]) {
        s.leaves(c, { from: 0.5, to: 0.8, count: 2, len: () => 19, spread: 40, shape: LEAF.elliptic, stalk: 2, tip: 20 });
      }
      leafPair(middle, 0.62, 19, LEAF.elliptic);
      leafPair(left, 0.62, 15, LEAF.elliptic);
    } else if (v === 1) {
      s.daisy(polar(top, 17, top.deg), 18, 16, 4);
      s.cornflower(l, l.deg, 13);
      s.bell(polar(rt, 1, rt.deg), rt.deg + 50, 19);
      s.bell(polar(rt, 1, rt.deg), rt.deg - 10, 16);
      s.ear(ll, ll.deg, 22);
      s.umbel(lr, 15, 9, lr.deg);
      leafPair(middle, 0.62, 20, LEAF.lance);
      leafPair(right, 0.55, 15, LEAF.lance);
    } else {
      s.lobed(top, top.deg, 42, 'oak', 2);
      s.hip(l, l.deg, 19);
      s.hip(l, l.deg - 45, 15);
      s.berries(rt, rt.deg, 5.4, 5, 12);
      s.acorn(ll, ll.deg + 30, 21);
      s.acorn(ll, ll.deg - 20, 17);
      s.leaves(lowRight, { from: 0.5, to: 0.8, count: 2, len: () => 18, spread: 40, shape: LEAF.ovate, tip: 19, stalk: 2 });
      leafPair(left, 0.6, 15, LEAF.ovate);
    }
    s.bow(tie, 14);
    return s.svg();
  });
}

const all = (make: (v: Variant) => Motif): readonly Motif[] => [make(0), make(1), make(2)];

/** The chronicle set's drawings, three of each kind: the first the kind's own, the others its variants. */
export const CHRONICLE_VARIANTS: Readonly<Record<ChronicleDecorationKind, readonly Motif[]>> = {
  branch: all(branch),
  climber: all(climber),
  briar: all(briar),
  wildflowers: all(wildflowers),
  bracken: all(bracken),
  shoot: all(shoot),
  festoon: all(festoon),
  weeping: all(weeping),
  wreath: all(wreath),
  posy: all(posy),
};
