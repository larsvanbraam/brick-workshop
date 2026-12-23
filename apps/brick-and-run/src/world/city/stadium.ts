import {
  BOWL,
  EDGE,
  ROOF,
  SECTION,
  TURRET,
  TURRET_TOP,
  banner,
  beacon,
  booth,
  corner,
  dugout,
  floods,
  portal,
  scoreboard,
  stand,
  turretTower,
} from '../builds/arena.ts';
import type { Design as Drawn } from '../builds/homes.ts';
import { buildGoal } from '../builds/landmarks.ts';
import { Lots, landmark } from './lots.ts';
import { CITY_LAYER, STADIUM } from '../map/map.ts';

/** The Studium: the bowl round the pitch, what stands on its roof and what stands before its gates. */
export function stadium(lots: Lots) {
  const { x, z, halfWidth, halfLength, margin } = STADIUM;
  const [w, l] = [halfWidth + margin, halfLength + margin];
  const ground = CITY_LAYER * 3;
  const count = { stand: 0, light: 0 };
  /**
   * Puts something on a side of the bowl: 0 south, 1 east, 2 north and 3 west, `along` it from its
   * middle and `out` from its front row, facing the street unless it is `turned` to the pitch.
   */
  const put = (
    { color, build, ...size }: Drawn,
    side: number,
    along: number,
    out: number,
    { up = 0, turned = false, light = false } = {},
  ) => {
    const { width, depth } = size;
    const at = [
      { x: x + along, z: z + l + out },
      { x: x + w + out, z: z - along - width },
      { x: x - along - width, z: z - l - out - depth },
      { x: x - w - out - depth, z: z + along },
    ][side]!;
    const kind = light ? 'light' : 'stand';
    lots.add(
      landmark(`${kind}${count[kind]++}`, at, size, color, build, {
        quarters: side + (turned ? 2 : 0),
        foot: ground + up,
      }),
    );
  };
  const [azure, orange, gold] = [
    { lower: 1, upper: 322, crown: 322 },
    { lower: 4, upper: 25, crown: 322 },
    { lower: 14, upper: 14, crown: 322 },
  ];
  for (const side of [0, 1, 2, 3]) {
    const end = side % 2 === 0;
    const seats = side === 3 || side === 2 ? azure : orange;
    // A gate in the middle of every side, and what is left either side of it.
    const rest = end ? 18 : SECTION;
    put(stand(gold, true), side, -18, 0);
    for (const along of [-18 - rest, 18]) {
      put(stand(seats, false, rest), side, along, 0);
      put(floods(), side, along + rest / 2 - 6, 3, { up: EDGE, light: true });
    }
    if (!end) continue;
    put(portal(322), side, -20, BOWL);
    put(scoreboard(), side, -17, 10, { up: ROOF, turned: true });
    for (const along of [-30, 24]) put(booth(322), side, along, BOWL + 3);
    [-52, -42, -32, -22, 16, 26, 36, 46].forEach((along, i) =>
      put(banner(i % 2 ? 25 : 322), side, along, BOWL + 11),
    );
    const goal = { width: 8, depth: 1, height: 15 };
    const line = side ? z - halfLength : z + halfLength - 1;
    lots.add(landmark(`goal${side}`, { x: x - 4, z: line }, goal, 15, buildGoal));
  }
  // The corners, clockwise from the south-east, each with its tower.
  [orange, orange, azure, azure].forEach((seats, quarters) => {
    const [east, south] = [quarters < 2, quarters === 0 || quarters === 3];
    const spot = (from: number, size: number) => ({
      x: east ? x + w + from : x - w - from - size,
      z: south ? z + l + from : z - l - from - size,
    });
    const add = (id: string, { color, build, ...size }: Drawn, from: number, up = 0) =>
      lots.add(
        landmark(id, spot(from, size.width), size, color, build, { quarters, foot: ground + up }),
      );
    add(`stand${count.stand++}`, corner(seats), 0);
    add(`stand${count.stand++}`, turretTower(322), TURRET.at);
    add(`light${count.light++}`, beacon(), TURRET.at, TURRET_TOP);
  });
  for (const along of [-21, 9]) put(dugout(along > 0 ? 25 : 322), 3, along, -4, { turned: true });
}
