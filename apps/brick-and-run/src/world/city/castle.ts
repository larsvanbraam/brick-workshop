import { CASTLE, CORNER, GATE, KEEP_AT, MOAT } from '../places/castle.ts';
import { cabin, lookout } from '../builds/homes.ts';
import type { Design as Drawn } from '../builds/homes.ts';
import {
  cornerTower,
  curtain,
  drawbridge,
  gatehouse,
  greatHall,
  keep,
  wallStairs,
  well,
} from '../builds/keep.ts';
import { Lots, landmark } from './lots.ts';
import { CLEARINGS } from '../places/wild.ts';

/** The castle, and what little else is built in the woods. */

/** Castle Clutchalot: its walls and towers, the gate to the north, and what stands in the courtyard. */
export function castle(lots: Lots) {
  const { x0, z0, size, layer } = CASTLE;
  let index = 0;
  /** At studs in from the outside of the walls' north corner. */
  const put = (
    { color, build, ...lot }: Drawn,
    x: number,
    z: number,
    quarters = 0,
    foot: number = layer,
  ) =>
    lots.add(
      landmark(`castle${index++}`, { x: x0 + x, z: z0 + z }, lot, color, build, {
        quarters,
        foot: foot * 3,
      }),
    );
  const [near, far] = [-CORNER.out, size + CORNER.out - CORNER.size];
  put(cornerTower(), near, near);
  put(cornerTower(), near, far, 1);
  put(cornerTower(), far, far, 2);
  put(cornerTower(), far, near, 3);
  const from = near + CORNER.size;
  const between = far - from;
  put(curtain(between), from, size - 4);
  put(curtain(between), size - 4, from, 1);
  put(curtain(between), 0, from, 3);
  const gate = (size - GATE.width) / 2;
  for (const x of [from, gate + GATE.width]) put(curtain(gate - from), x, 0, 2);
  put(gatehouse(), gate, -GATE.out, 2);
  put(drawbridge(), size / 2 - 5, -MOAT.width, 0, MOAT.bed);
  put(wallStairs(), size - 7, 14, 1);
  put(greatHall(), 5, 14, 1);
  put(keep(), KEEP_AT.x, KEEP_AT.z, 2);
  put(well(), 37, 17);
}

/** What little is built in the woods: cabins in their clearings, and a lookout on the summit. */
export function backwoods(lots: Lots) {
  Object.entries(CLEARINGS).forEach(([name, { x, z, layer }], i) => {
    const { color, build, ...size } = name === 'summit' ? lookout() : cabin();
    const at = { x: x - size.width / 2, z: z - size.depth / 2 };
    lots.add(landmark(`wild${i}`, at, size, color, build, { foot: layer * 3 }));
  });
}
