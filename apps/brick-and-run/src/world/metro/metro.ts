import { getWorldBounds, trackEnds } from '@brick-workshop/engine';
import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Brick } from '@brick-workshop/engine';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import type { Structure } from '@brick-workshop/game/world/terrain.ts';
import type { Design } from '../builds/homes.ts';
import { WIDE, floor, pile } from '../builds/icons.ts';
import type { Add } from '../builds/icons.ts';
import { METRO_STOPS, STAIRS } from '../map/map.ts';
import { hall, tunnelMouth, viaduct } from './viaduct.ts';
import { BACK, EDGE, EXIT, HALF, PLATFORM, STOPS, metroLine } from './under.ts';

/** What is built for the Brickami Metro: the ways in on the street, and the stations and tunnels. */

const [WHITE, RED, DARK, YELLOW, LAMP] = [15, 4, 72, 14, 46];
const M = ['X....X', 'XX..XX', 'X.XX.X', 'X....X', 'X....X'];

/** A way in: a roof on two walls over the stairs, with a big red M over them. Faces +z. */
export function metroEntrance(accent: number): Design {
  const build = () => {
    const { pieces, add } = pile();
    const deep = STAIRS.deep + 2;
    for (let course = 0; course < 6; course++)
      for (const x of [0, 6])
        for (let z = course % 2 ? 0 : 2; z < deep; z += 4)
          add(z + 4 <= deep ? '3001' : '3003', course === 4 ? accent : WHITE, x, course * 3, z);
    // Every other course starts with a short one, so the joints do not line up.
    for (let course = 0; course < 6; course += 2)
      for (const x of [0, 6]) add('3003', course === 4 ? accent : WHITE, x, course * 3, 0);
    // The end wall, and the roof.
    for (let course = 0; course < 6; course++)
      addRun(add, 'brick', WHITE, 'x', 2, course * 3, 0, 4);
    floor(add, { x: 0, z: 0, w: 8, d: deep }, 18, DARK, 'x');
    [...M].reverse().forEach((row, course) => {
      const cells = `.${row}.`;
      for (let from = 0; from < cells.length;) {
        let to = from;
        while (to < cells.length && cells[to] === cells[from]) to++;
        const color = cells[from] === 'X' ? WHITE : RED;
        addRun(add, 'brick', color, 'x', from, 19 + course * 3, deep - 1, to - from);
        from = to;
      }
    });
    addRun(add, 'plate', RED, 'x', 0, 19 + M.length * 3, deep - 1, 8);
    return pieces;
  };
  return { width: 8, depth: STAIRS.deep + 2, height: 20 + M.length * 3, color: RED, build };
}

const FOOT = PLATFORM * 3;
const CEILING = 14 * 3;

/** Something underground: a box out from a stretch of track, with its pieces drawn within it. */
function part(
  id: string,
  box: { x0: number; z0: number; x1: number; z1: number; bottom: number; top: number },
  color: number,
  draw: (add: Add) => void,
  block = false,
): Structure {
  let pieces: ReturnType<Structure['pieces']> | null = null;
  return {
    id,
    anchor: { x: box.x0, z: box.z0 },
    bounds: box,
    color,
    ...(block ? {} : { block: false }),
    pieces: () => {
      if (pieces) return pieces;
      const { pieces: laid, add } = pile();
      draw(add);
      pieces = laid.map((piece: Piece, index) => ({ ...piece, id: `${id}-${index}` }));
      return pieces;
    },
  };
}

/** From `a` to `b` studs out from a stop's track, on its platform's side, as a stretch of z. */
const span = (stop: { z: number; out: number }, a: number, b: number) =>
  stop.out < 0 ? { z0: stop.z - b, z1: stop.z - a } : { z0: stop.z + a, z1: stop.z + b };

/** The stairs to the street: tiled walls up either side, a roof over them, and a lamp half way. */
function stairwell(index: number): Structure[] {
  const stop = STOPS[index]!;
  const { color } = METRO_STOPS[index]!;
  const [x0, x1] = [stop.x - EXIT.half, stop.x + EXIT.half];
  const roof = EXIT.roof * 3;
  const cover = span(stop, BACK + 1, BACK + 15);
  // On the edge of the hall's roof: any further in it would be in the way of whoever comes down.
  const lintel = span(stop, BACK + 1, BACK + 2);
  const end = span(stop, BACK + EXIT.deep - 1, BACK + EXIT.deep);
  const sides = span(stop, BACK, BACK + EXIT.deep - 1);
  const lamp = span(stop, BACK + 7, BACK + 8);
  const tiles = (y: number) => {
    const up = Math.floor((y - FOOT) / 3) % 6;
    return up === 3 ? color : WHITE;
  };
  return [
    part(
      `underexit${index}`,
      { x0: x0 - 2, z0: cover.z0, x1: x1 + 2, z1: cover.z1, bottom: roof, top: roof + 1 },
      DARK,
      (add) => {
        for (let x = x0 - 2; x < x1 + 2; x += 2) add(WIDE[14]!, DARK, x, roof, cover.z0);
      },
      true,
    ),
    part(
      `undershaft${index}`,
      {
        x0,
        z0: Math.min(sides.z0, end.z0),
        x1,
        z1: Math.max(sides.z1, end.z1),
        bottom: FOOT,
        top: roof,
      },
      WHITE,
      (add) => {
        // Over the roof of the hall, where the stairs' own is higher.
        for (let y = CEILING + 1; y + 3 <= roof; y += 3)
          addRun(add, 'brick', tiles(y), 'x', x0, y, lintel.z0, x1 - x0);
        for (let y = FOOT + 3; y < roof; y += 3) {
          // From each step up, as far as the lintel lets it.
          const from = y >= CEILING ? BACK + 2 : BACK;
          const to = Math.min(BACK + EXIT.deep - 1, BACK + 2 * (y / 3 - PLATFORM));
          if (to <= from) continue;
          const { z0 } = span(stop, from, to);
          for (const x of [x0, x1 - 1]) addRun(add, 'brick', tiles(y), 'z', x, y, z0, to - from);
        }
        for (let y = (PLATFORM + 1 + (EXIT.deep - 2) / 2) * 3; y < roof; y += 3)
          addRun(add, 'brick', tiles(y), 'x', x0, y, end.z0, x1 - x0);
      },
    ),
    part(
      `glim${index * 10 + 8}`,
      {
        x0: stop.x,
        z0: lamp.z0,
        x1: stop.x + 1,
        z1: lamp.z1,
        bottom: (PLATFORM + 4) * 3,
        top: roof - 1,
      },
      LAMP,
      (add) => add('3062b', LAMP, stop.x, roof - 3, lamp.z0),
    ),
  ];
}

/** One station: its roof, a row of pillars, tiled walls in its own colour, benches and lamps. */
function station(index: number): Structure[] {
  const stop = STOPS[index]!;
  const { color } = METRO_STOPS[index]!;
  const out: Structure[] = [];
  for (let along = -48; along < 48; along += 16) {
    const x = stop.x + along;
    const hall = Math.abs(along + 8) < HALF + 4;
    const { z0, z1 } = span(stop, 7, 21);
    if (hall || Math.abs(along + 8) < HALF + 16)
      out.push(
        part(
          `underroof${index}s${along}`,
          { x0: x, z0, x1: x + 16, z1, bottom: CEILING, top: CEILING + 1 },
          DARK,
          (add) => {
            for (let i = 0; i < 16; i += 2) add(WIDE[14]!, DARK, x + i, CEILING, z0);
          },
          true,
        ),
      );
    if (!hall) continue;
    const pillar = span(stop, 6, 8);
    out.push(
      part(
        `underpillar${index}s${along}`,
        {
          x0: x + 7,
          z0: pillar.z0,
          x1: x + 9,
          z1: pillar.z1,
          bottom: FOOT,
          top: CEILING,
        },
        color,
        (add) => {
          for (let i = 0; i < 7; i++)
            add(
              '3941',
              i === 0 || i === 6 ? DARK : i === 3 ? WHITE : color,
              x + 7,
              FOOT + i * 3,
              pillar.z0,
            );
        },
      ),
    );
    // The lamp hangs between the pillars and the wall; its light falls on the platform.
    const lamp = span(stop, 12, 13);
    out.push(
      part(
        `glim${index * 10 + (along + 48) / 16}`,
        { x0: x + 7, z0: lamp.z0, x1: x + 8, z1: lamp.z1, bottom: FOOT, top: CEILING - 1 },
        LAMP,
        (add) => add('3062b', LAMP, x + 7, CEILING - 3, lamp.z0),
      ),
    );
  }
  // The back wall, tiled, with a gap for the way out.
  const wall = span(stop, BACK - 1, BACK);
  for (const [from, to] of [
    [-HALF, -EXIT.half],
    [EXIT.half, HALF],
  ] as const)
    out.push(
      part(
        `underwall${index}s${from}`,
        {
          x0: stop.x + from,
          z0: wall.z0,
          x1: stop.x + to,
          z1: wall.z1,
          bottom: FOOT,
          top: CEILING,
        },
        WHITE,
        (add) => {
          for (let course = 0; course < 7; course++)
            addRun(
              add,
              'brick',
              course === 0 ? DARK : course === 3 || course === 4 ? color : WHITE,
              'x',
              stop.x + from,
              FOOT + course * 3,
              wall.z0,
              to - from,
            );
        },
      ),
    );
  const bench = span(stop, BACK - 4, BACK - 2);
  for (const at of [-26, -14, 14, 22]) {
    const x = stop.x + at;
    out.push(
      part(
        `underbench${index}s${at}`,
        { x0: x, z0: bench.z0, x1: x + 4, z1: bench.z1, bottom: FOOT, top: FOOT + 4 },
        color,
        (add) => {
          for (const leg of [0, 3]) addRun(add, 'brick', DARK, 'z', x + leg, FOOT, bench.z0, 2);
          add('3020', color, x, FOOT + 3, bench.z0, 90);
        },
      ),
    );
  }
  out.push(...stairwell(index));
  // The sign over it: a yellow band, which is what the way out is everywhere.
  const sign = span(stop, BACK - 1, BACK);
  out.push(
    part(
      `undersign${index}`,
      {
        x0: stop.x - EXIT.half,
        z0: sign.z0,
        x1: stop.x + EXIT.half,
        z1: sign.z1,
        bottom: FOOT + 18,
        top: CEILING,
      },
      YELLOW,
      (add) =>
        addRun(add, 'brick', YELLOW, 'x', stop.x - EXIT.half, FOOT + 18, sign.z0, EXIT.half * 2),
    ),
  );
  return out;
}

/** The track, the roofs over the tunnels and a lamp every so often. */
function tunnels(): Structure[] {
  const { bricks, open } = metroLine();
  return [...bricks, ...open].flatMap((brick, index): Structure[] => {
    const below = index < bricks.length;
    const bounds = getWorldBounds(brick);
    const box = {
      x0: Math.floor(bounds.minX + 0.01),
      z0: Math.floor(bounds.minZ + 0.01),
      x1: Math.ceil(bounds.maxX - 0.01),
      z1: Math.ceil(bounds.maxZ - 0.01),
    };
    const out: Structure[] = [
      {
        id: brick.id,
        anchor: { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 },
        bounds: { ...box, bottom: bounds.minY, top: bounds.maxY },
        color: brick.color,
        block: false,
        strip: {
          points: trackEnds(brick)
            .slice(0, 2)
            .map((end) => [end.x, end.z] as const),
          width: 8,
        },
        pieces: () => [brick],
      },
    ];
    const straight = box.x1 - box.x0 === 16 && box.z1 - box.z0 === 8;
    if (straight && below) {
      const middle = (box.z0 + box.z1) / 2;
      out.push(
        part(
          `underroof${index}t`,
          {
            x0: box.x0,
            z0: middle - 7,
            x1: box.x1,
            z1: middle + 7,
            bottom: CEILING,
            top: CEILING + 1,
          },
          DARK,
          (add) => {
            for (let i = 0; i < 16; i += 2) add(WIDE[14]!, DARK, box.x0 + i, CEILING, middle - 7);
          },
          true,
        ),
      );
    }
    if (index % 2 === 0 && below) {
      const at = middleOfTrack(brick);
      const [x, z] = [Math.floor(at.x), Math.floor(at.z)];
      out.push(
        part(
          `glim${1000 + index}`,
          { x0: x, z0: z, x1: x + 1, z1: z + 1, bottom: 2 * 3 + 4, top: CEILING - 1 },
          LAMP,
          (add) => add('3062b', LAMP, x, CEILING - 3, z),
        ),
      );
    }
    return out;
  });
}

/** The middle of a track section, between its two ends. */
function middleOfTrack(brick: Brick) {
  const [a, b] = trackEnds(brick);
  return { x: (a!.x + b!.x) / 2, z: (a!.z + b!.z) / 2 };
}

/** The bridge, the tunnel it comes out of and the hall it goes into. */
export const railBridge = (ground: (x: number, z: number) => number): Structure[] =>
  [...viaduct(ground), ...tunnelMouth(), hall()].map(({ id, box, color, block, draw }) =>
    part(id, box, color, draw, block),
  );

/** Over each bend: plates across it, as far as its walls. */
function bends(): Structure[] {
  const [first, last] = [STOPS[0]!, STOPS.at(-1)!];
  const middle = (first.z + last.z) / 2;
  const radius = (last.z - first.z) / 2;
  const ends = [
    { x: Math.min(...STOPS.map(({ x }) => x)) - 112, way: -1 },
    { x: Math.max(...STOPS.map(({ x }) => x)) + 112, way: 1 },
  ];
  const reach = radius + EDGE + 3;
  return ends.flatMap(({ x, way }, end) => {
    const out: Structure[] = [];
    for (let row = -Math.ceil(reach / 14); row < reach / 14; row++) {
      const z0 = middle + row * 14;
      // Where the bend's ring is, over these studs of z.
      const near = row >= 0 ? row * 14 : -(row + 1) * 14;
      const far = near + 14;
      if (near > reach) continue;
      const outer = Math.sqrt(Math.max(0, reach ** 2 - near ** 2));
      const inner = far < radius - EDGE - 3 ? Math.sqrt((radius - EDGE - 3) ** 2 - far ** 2) : 0;
      const [a, b] = [Math.floor(inner / 2) * 2, Math.ceil(outer / 2) * 2];
      const x0 = way < 0 ? x - b : x + a;
      out.push(
        part(
          `underbend${end}s${row}`,
          { x0, z0, x1: x0 + b - a, z1: z0 + 14, bottom: CEILING, top: CEILING + 1 },
          DARK,
          (add) => {
            for (let i = 0; i < b - a; i += 2) add(WIDE[14]!, DARK, x0 + i, CEILING, z0);
          },
          true,
        ),
      );
    }
    return out;
  });
}

/** Everything underground. */
export const metroStructures = (): Structure[] => [
  ...tunnels(),
  ...bends(),
  ...STOPS.flatMap((_, index) => station(index)),
];
