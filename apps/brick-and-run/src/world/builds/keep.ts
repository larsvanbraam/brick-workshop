import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import { hash2 } from '@brick-workshop/game/world/noise.ts';
import { turnPieces } from '@brick-workshop/game/world/houses.ts';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { gable, room } from './homes.ts';
import type { Design } from './homes.ts';
import { WIDE, floor, pile, roundCourse, roundFloor } from './icons.ts';
import type { Add } from './icons.ts';
import { KEEP } from '../places/castle.ts';
import { painted } from './towers.ts';

/** What Castle Clutchalot is made of. Everything faces +z, which for a wall is away from the castle. */

const { side: SIDE, steps: STEPS, storey: STOREY, storeys: STOREYS } = KEEP;
const [STONE, DARK, PALE, MOSS] = [71, 72, 151, 378];
const [SLATE, RED, GOLD, WOOD, PLANK, GLASS] = [272, 4, 14, 308, 70, 43];

/** Old walls: here and there a stone of another shade, or with moss on it. */
const weathered = (pieces: readonly Piece[], salt: number): Piece[] =>
  pieces.map((piece, index) => {
    if (piece.color !== STONE) return piece;
    const dice = hash2(salt, index, piece.y);
    const color =
      dice < 0.12 ? DARK : dice < 0.24 ? PALE : dice > 0.96 && piece.y < 24 ? MOSS : STONE;
    return { ...piece, color };
  });

const design = (
  width: number,
  depth: number,
  height: number,
  color: number,
  draw: (add: Add) => void,
): Design => ({
  width,
  depth,
  height,
  color,
  build: () => {
    const { pieces, add } = pile();
    draw(add);
    return weathered(pieces, width * 31 + depth);
  },
});

/** Plates up to the walk along the walls: seven bricks and its floor. */
export const WALK = 22;
/** Up seven bricks, a brick at a time, along x: three studs wide. */
export const wallStairs = () =>
  design(14, 3, WALK - 1, STONE, (add) => {
    for (let step = 0; step < 7; step++)
      for (let i = 0; i <= step; i++) add('3002', STONE, step * 2, i * 3, 0);
  });

/** Two on and two off, along the top of a wall. */
const merlon = (at: number) => at % 4 < 2;

/** A stretch of curtain wall: two faces, and a walk between them behind a parapet. */
export const curtain = (length: number) =>
  design(length, 4, WALK + 6, STONE, (add) => {
    for (let course = 0; course < 7; course++) {
      const y = course * 3;
      const color = course ? STONE : DARK;
      addRun(add, 'brick', color, 'x', 0, y, 0, length);
      // Arrow slits, two bricks tall.
      const slit = (x: number) => (course === 3 || course === 4) && x % 10 === 7;
      for (let from = 0; from < length;) {
        let to = from;
        while (to < length && !slit(to)) to++;
        if (to > from) addRun(add, 'brick', color, 'x', from, y, 3, to - from);
        from = to + 1;
      }
      // Its ends, for where there is nothing against them.
      for (const x of [0, length - 1]) addRun(add, 'brick', color, 'z', x, y, 1, 2);
    }
    for (let x = 0; x < length; x += 2) add('3020', (x / 2) % 3 ? PALE : DARK, x, WALK - 1, 0);
    addRun(add, 'brick', STONE, 'x', 0, WALK, 3, length);
    for (let x = 0; x < length; x += 4) add('3004', STONE, x, WALK + 3, 3, 90);
  });

/** A corner tower under a pointed roof, with a doorway onto the walks to its +x and its +z. */
export const cornerTower = () =>
  design(14, 14, 79, SLATE, (add) => {
    const size = 14;
    for (let course = 0; course < 7; course++)
      roundCourse(add, size, 0, course * 3, 0, course ? STONE : DARK, course);
    roundFloor(add, size, 0, WALK - 1, 0, PALE);
    // Doorways four studs wide, each under a stone of six.
    const door = (a: number, b: number, course: number) => {
      const stone = course === 5 && a > 12;
      return a > 11 && course < 6 && (stone ? b > 2 && b < 9 : b > 3 && b < 8);
    };
    for (const [x, z, rotation] of [
      [13, 3, 0],
      [3, 13, 90],
    ] as const)
      add('3009', DARK, x, WALK + 15, z, rotation);
    let y = WALK;
    for (let course = 0; course < 7; course++, y += 3)
      roundCourse(
        add,
        size,
        0,
        y,
        0,
        course === 6 ? DARK : STONE,
        course,
        (x, z) => door(x, z, course) || door(z, x, course),
      );
    roundFloor(add, size, 0, y++, 0, SLATE);
    for (let width = 12; width > 2; width -= 2) {
      for (let course = 0; course < 2; course++, y += 3)
        roundCourse(add, width, 7 - width / 2, y, 7 - width / 2, SLATE, course);
      roundFloor(add, width, 7 - width / 2, y++, 7 - width / 2, SLATE);
    }
  });

/** The gatehouse: a way through ten studs wide, a guardroom over it, and red banners. */
export const gatehouse = () =>
  design(24, 12, 47, STONE, (add) => {
    const banner = (at: number, course: number) =>
      (at > 1 && at < 5) || (at > 18 && at < 22)
        ? course > 1 && course < 8
          ? course === 5 && (at === 3 || at === 20)
            ? GOLD
            : RED
          : STONE
        : STONE;
    for (let course = 0; course < 8; course++) {
      const y = course * 3;
      for (const x of [0, 17])
        painted(add, { x, z: 0, w: 7, d: 12 }, y, course, (at, side) => {
          const across = side === 'left' ? x : side === 'right' ? x + 6 : x + at;
          const front = side === 'front' || ((side === 'left' || side === 'right') && at === 11);
          const back = side === 'back' || ((side === 'left' || side === 'right') && !at);
          const inner = across === 6 || across === 17;
          // The arches stand on the inner corners, and the beam of the portcullis in the walls.
          if (inner && (front || back) && course > 4) return -1;
          if (inner && at === 9 && course === 5) return -1;
          if (!course) return DARK;
          return front ? banner(across, course) : STONE;
        });
    }
    for (const z of [0, 11]) add('14707', DARK, 6, 15, z, 90);
    // The portcullis, up, as it has been since the rope went missing.
    add('6112', DARK, 6, 15, 9, 90);
    for (const x of [7, 11]) add('3185', DARK, x, 18, 9, 90);
    for (const x of [15, 16]) for (const y of [18, 21]) add('3062b', DARK, x, y, 9);
    const box = { x: 0, z: 0, w: 24, d: 12 };
    floor(add, box, 24, PALE);
    // The guardroom, open to the walks on either side.
    for (let course = 0; course < 5; course++)
      addRing(add, 'brick', STONE, 0, 0, 24, 12, 25 + course * 3, course, (x, z) => {
        if (x === 0 || x === 23) return z > 4 && z < 9;
        return course > 1 && course < 4 && (x % 8 === 3 || x % 8 === 4);
      });
    floor(add, box, 40, PALE);
    addRing(add, 'brick', DARK, 0, 0, 24, 12, 41, 0);
    addRing(add, 'brick', STONE, 0, 0, 24, 12, 44, 0, (x, z) => !merlon(x + z));
  });

/** Planks over the moat, resting on a pier. Its foot is on the moat's bed. */
export const drawbridge = () =>
  design(10, 8, 9, PLANK, (add) => {
    for (let course = 0; course < 2; course++)
      addRing(add, 'brick', DARK, 0, 3, 10, 2, course * 3, course);
    for (let x = 0; x < 10; x += 2) for (const y of [6, 7]) add(WIDE[8]!, WOOD, x, y, 0);
    for (let z = 0; z < 8; z += 2) add(WIDE[10]!, z % 4 ? PLANK : 28, 0, 8, z, 90);
  });

/**
 * A storey of the keep, with its stair up the left side: from the corner at the back to the one at the
 * front, where the next one starts. Turned a quarter from storey to storey, they wind all the way up.
 */
function storey(door: boolean): Piece[] {
  const { pieces, add } = pile();
  for (let course = 0; course < STEPS; course++)
    addRing(
      add,
      'brick',
      course || !door ? STONE : DARK,
      0,
      0,
      SIDE,
      SIDE,
      course * 3,
      course,
      (x, z) => {
        const along = x === 0 || x === SIDE - 1 ? z : x;
        if (door && z === SIDE - 1 && course < 5 && x > 7 && x < 12) return true;
        return course > 1 && course < 4 && (along === 6 || along === 13);
      },
    );
  for (let step = 0; step < STEPS; step++)
    for (let i = 0; i <= step; i++)
      add('3002', i === step ? PALE : STONE, 1, i * 3, 4 + step * 2, 90);
  // The floor over it, but for where the stair comes up.
  const y = STEPS * 3;
  for (let z = 0; z < SIDE; z += 2) add(WIDE[16]!, z % 4 ? WOOD : PLANK, 4, y, z, 90);
  for (const z of [0, 2, 16, 18]) add('3020', PLANK, 0, y, z, 90);
  addRun(add, 'plate', STONE, 'z', 0, y, 4, 12);
  return pieces;
}

/** The keep: six storeys, a stair that winds up inside, and on its roof a stone with something in it. */
export const keep = () =>
  design(SIDE, SIDE, STOREYS * STOREY + 6, STONE, (add) => {
    for (let level = 0; level < STOREYS; level++)
      for (const { partId, color, x, y, z, rotation } of turnPieces(
        storey(!level),
        level,
        SIDE,
        SIDE,
      ))
        add(partId, color, x, y + level * STOREY, z, rotation);
    const roof = STOREYS * STOREY;
    addRing(add, 'brick', DARK, 0, 0, SIDE, SIDE, roof, 0);
    addRing(add, 'brick', STONE, 0, 0, SIDE, SIDE, roof + 3, 0, (x, z) => !merlon(x + z));
    add('3031', DARK, 8, roof, 8);
    add('3003', PALE, 9, roof + 1, 9);
  });

/** The great hall, a throne at one end and two long tables nobody can sit at. */
export const greatHall = () =>
  design(28, 16, 45, 320, (add) => {
    const box = { x: 0, z: 1, w: 28, d: 14 };
    const top = room(add, box, 0, STONE, DARK, {
      door: 12,
      front: [2, 7, 19, 24],
      back: [4, 12, 22],
      band: { 0: DARK, 6: PALE },
    });
    gable(add, box, top, 320, STONE);
    for (const x of [8, 14, 20]) add('69729', RED, x, 0, 7, 90);
    // The dais and the throne, facing down the hall.
    floor(add, { x: 1, z: 4, w: 6, d: 8 }, 0, PALE);
    add('3001', GOLD, 2, 1, 6);
    for (const y of [4, 7]) add('3010', GOLD, 2, y, 6);
    for (const z of [6, 9]) add('3005', RED, 3, 4, z);
    add('3010', RED, 2, 10, 6);
    for (const z of [3, 11]) {
      for (const x of [9, 13, 18, 22]) add('3003', WOOD, x, 0, z);
      for (const x of [9, 17]) add(WIDE[8]!, PLANK, x, 3, z, 90);
      for (const x of [10, 14, 19, 23]) add('4589', GOLD, x, 4, z);
    }
  });

/** A well, with a roof over it to keep the water dry. */
export const well = () =>
  design(8, 8, 29, WOOD, (add) => {
    roundFloor(add, 8, 0, 0, 0, DARK);
    roundFloor(add, 4, 2, 1, 2, GLASS);
    for (let course = 0; course < 2; course++)
      roundCourse(add, 8, 0, 1 + course * 3, 0, course ? PALE : STONE, course);
    for (const x of [0, 7]) for (let i = 0; i < 5; i++) add('3005', WOOD, x, 7 + i * 3, 3);
    add(WIDE[8]!, PLANK, 0, 22, 3, 90);
    for (let x = 0; x < 8; x += 2) {
      add('3039', 320, x, 23, 2);
      add('3039', 320, x, 23, 4, 180);
      add('3043', 320, x, 26, 3);
    }
  });
