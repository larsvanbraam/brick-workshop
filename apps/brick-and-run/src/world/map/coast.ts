/**
 * Brickami's coastline, from a freehand sketch: the mainland, the beach side, and two islands in the
 * bay between them. Points are in the sketch's own units; `spot` turns them into world studs.
 */

export type Outline = readonly (readonly [x: number, y: number])[];

const SCALE = 1.25;
/**
 * The scene is the world's mirror image, and so is the map, which shows what the player sees. The
 * sketch is how the city should look, so world x runs from its right to its left.
 */
const OFFSET = { x: 2070, z: 40 } as const;

/** A place on the sketch, in world studs. */
export const spot = (x: number, y: number) => ({
  x: OFFSET.x - x * SCALE,
  z: OFFSET.z + y * SCALE,
});
/** The other way round: world studs on the sketch. */
export const sketch = (x: number, z: number) => ({
  x: (OFFSET.x - x) / SCALE,
  y: (z - OFFSET.z) / SCALE,
});

// prettier-ignore
export const MAINLAND: Outline = [
  [97, 272], [100, 200], [115, 135], [148, 85], [190, 55], [250, 24], [310, 15], [390, 17],
  [440, 42], [470, 32], [490, 0], [580, 0], [632, 25], [670, 90], [700, 140], [712, 180],
  [697, 210], [690, 290], [672, 350], [655, 460], [640, 560], [625, 640], [618, 760], [617, 980],
  [622, 1160], [637, 1300], [657, 1420], [664, 1520], [664, 1640], [703, 1755], [712, 1790],
  [711, 1825], [670, 1855], [600, 1867], [480, 1863], [360, 1855], [170, 1815], [80, 1785],
  [48, 1792], [48, 1730], [85, 1620], [93, 1510], [110, 1400], [142, 1295], [110, 1280],
  [99, 1220], [99, 1060], [122, 860], [160, 730], [213, 617], [198, 560], [190, 440],
  [175, 360], [140, 320],
];
// prettier-ignore
export const BEACH_SIDE: Outline = [
  [1069, 111], [1150, 96], [1240, 78], [1300, 100], [1350, 155], [1395, 218], [1422, 375],
  [1465, 470], [1497, 640], [1555, 907], [1560, 1000], [1530, 1250], [1508, 1440], [1495, 1600],
  [1478, 1710], [1445, 1793], [1330, 1782], [1180, 1782], [1070, 1788], [1045, 1720],
  [1042, 1480], [1057, 1384], [1035, 1240], [1005, 1090], [1000, 980], [1005, 800], [1026, 690],
  [1005, 600], [982, 465], [990, 320], [1020, 230], [1045, 155],
];
// prettier-ignore
const NORTH_ISLAND: Outline = [
  [873, 133], [910, 138], [925, 160], [922, 200], [910, 240], [875, 300], [868, 330], [869, 430],
  [845, 510], [815, 540], [775, 551], [725, 528], [735, 450], [765, 370], [805, 265], [840, 190],
];
// prettier-ignore
const SOUTH_ISLAND: Outline = [
  [900, 905], [870, 885], [835, 886], [780, 908], [750, 960], [732, 1020], [725, 1080],
  [732, 1125], [757, 1200], [753, 1268], [815, 1279], [875, 1279], [895, 1210], [905, 1085],
  [896, 1040],
];

/** Where an outline's west and east shores are at a height on the sketch. */
export function shoresAt(outline: Outline, y: number): [west: number, east: number] {
  let [west, east] = [Infinity, -Infinity];
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length]!;
    if (ay > y === by > y) return;
    const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
    west = Math.min(west, x);
    east = Math.max(east, x);
  });
  return [west, east];
}

const OUTLINES = [MAINLAND, BEACH_SIDE, NORTH_ISLAND, SOUTH_ISLAND].map((outline) =>
  outline.map(([x, y]) => spot(x, y)),
);

/** Studs inland of an outline, negative outside it. */
function insideBy(outline: readonly { x: number; z: number }[], x: number, z: number) {
  let nearest = Infinity;
  let inside = false;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    const [vx, vz] = [b.x - a.x, b.z - a.z];
    const t = ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz);
    const along = Math.max(0, Math.min(1, t));
    nearest = Math.min(nearest, Math.hypot(x - a.x - vx * along, z - a.z - vz * along));
    if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / vz) * vx) inside = !inside;
  }
  return inside ? nearest : -nearest;
}

/** The distance is worked out on a lattice, once, and eased between: every stud asks for it. */
const LATTICE = 8;
const lattice = new Map<number, number>();
function latticeAt(i: number, j: number) {
  const key = (i + 5000) * 10000 + j + 5000;
  let value = lattice.get(key);
  if (value === undefined) {
    value = Math.max(...OUTLINES.map((outline) => insideBy(outline, i * LATTICE, j * LATTICE)));
    lattice.set(key, value);
  }
  return value;
}

/** Studs inland from the drawn coast, negative at sea. */
export function drawnCoast(x: number, z: number) {
  const [u, v] = [x / LATTICE, z / LATTICE];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [s, t] = [u - i, v - j];
  const top = latticeAt(i, j) * (1 - s) + latticeAt(i + 1, j) * s;
  const bottom = latticeAt(i, j + 1) * (1 - s) + latticeAt(i + 1, j + 1) * s;
  return top * (1 - t) + bottom * t;
}
