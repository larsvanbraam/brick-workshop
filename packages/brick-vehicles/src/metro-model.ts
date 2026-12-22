import type { Brick } from '@brick-workshop/engine';
import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import { BOGIE_LENGTH, bogies, chassis } from '@brick-workshop/engine/examples/steam-train';
import type { Bogie, Placement } from './models';
import type { RailSpec } from './rail';
import { carParts } from './train-model';

/** A metro train: three silver cars with a coloured stripe, windows all round and doors both sides. */

const LENGTH = 18;
const CARS = 3;
const GAP = 1;
const [SILVER, DARK, GLASS, LIGHT, POLE] = [71, 72, 47, 46, 14];
/** Where each bogie starts, in studs from the rear of its car. */
const BOGIES = [1, LENGTH - 1 - BOGIE_LENGTH] as const;
/** The doorways: two studs wide, where `parkedBoxes` leaves them open. */
const isDoor = (x: number) => x === 3 || x === 4;

/** One car, rear at x 0 and the front at +x, six studs across. */
function car(stripe: number, front: boolean, back: boolean): Brick[] {
  const bricks: Brick[] = [];
  const add = (partId: string, color: number, x: number, y: number, z: number, rotation = 0) =>
    void bricks.push({
      id: `metro-${bricks.length}`,
      partId,
      color,
      x,
      y,
      z: z - 3,
      rotation: rotation as Brick['rotation'],
    });
  bogies(add, 0, 0, ...BOGIES);
  chassis(add, 0, LENGTH, DARK, { behind: false, ahead: false });
  const deck = 10;
  const ends = (x: number) => (front && x === LENGTH - 1) || (back && x === 0);
  const lamp = (x: number, z: number) => ends(x) && (z === 1 || z === 4);
  [SILVER, stripe, GLASS, GLASS, SILVER].forEach((color, course) => {
    const y = deck + course * 3;
    addRing(
      add,
      'brick',
      color,
      0,
      0,
      LENGTH,
      6,
      y,
      course,
      (x, z) => ((z === 0 || z === 5) && isDoor(x)) || (course === 0 && lamp(x, z)),
    );
    if (course === 0)
      for (const x of [0, LENGTH - 1])
        for (const z of [1, 4]) if (lamp(x, z)) add('3005', LIGHT, x, y, z);
  });
  // The floor inside, the poles to hold on to, and the roof.
  for (let x = 1; x < LENGTH - 1; x += 2) add('3020', DARK, x, deck, 1);
  for (const x of [6, 11]) for (let i = 0; i < 4; i++) add('3062b', POLE, x, deck + 1 + i * 3, 2);
  for (let x = 0; x < LENGTH; x += 2) add('3795', SILVER, x, deck + 15, 0);
  addRun(add, 'plate', stripe, 'x', 2, deck + 16, 2, LENGTH - 4);
  addRun(add, 'plate', stripe, 'x', 2, deck + 16, 3, LENGTH - 4);
  return bricks;
}

/** The train on its rails: quicker off the mark than steam, and quicker to stop. */
export const METRO_TRAIN: RailSpec = {
  maxSpeed: 34,
  reverseSpeed: 12,
  acceleration: 7,
  braking: 15,
  drag: 2.2,
  wheelRadius: 1.2,
  cars: Array.from({ length: CARS }, (_, i) => LENGTH / 2 + i * (LENGTH + GAP)),
  lengths: Array.from({ length: CARS }, () => LENGTH),
  kinds: Array.from({ length: CARS }, (_, i) => (i ? 'wagon' : 'locomotive')),
  bogies: Array.from({ length: CARS }, () => {
    const pivots = BOGIES.map((start) => start + BOGIE_LENGTH / 2 - LENGTH / 2);
    return [pivots[0]!, pivots[1]!] as const;
  }),
  length: CARS * LENGTH + (CARS - 1) * GAP,
};

/** The cars, front one first, each about its own middle. */
export const metroCars = (stripe: number): { body: Placement[]; bogies: Bogie[] }[] =>
  Array.from({ length: CARS }, (_, i) =>
    carParts(car(stripe, i === 0, i === CARS - 1), LENGTH / 2),
  );
