/** The part catalogue: the hand-made parts, then those measured from LDraw meshes. */
import { MEASURED_PARTS } from '../measured-parts.ts';
import { radians } from './math.ts';
import type { ConnectionSite, ModelBody, Part, TrackModelEnd } from './part-types.ts';

function rectangularConnections(width: number, depth: number): Part['connections'] {
  const sites = Array.from({ length: width * depth }, (_, index) => ({
    x: index % width,
    z: Math.floor(index / width),
  }));
  return { topStuds: sites, bottomReceivers: sites };
}

function basicPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  kind: Part['kind'] = 'brick',
  shape?: Part['shape'],
): Part {
  const connections = rectangularConnections(width, depth);
  return {
    id,
    name,
    width,
    depth,
    height,
    kind,
    family:
      shape === 'inverted-slope'
        ? 'slope'
        : (shape ?? (kind === 'brick' && height > 3 ? 'tall' : undefined)),
    shape,
    ldrawRotation: shape ? 0 : width === depth ? 0 : 90,
    ...(shape === 'slope' ? { ldrawCenter: { x: 0, z: -10 } } : {}),
    connections: {
      ...connections,
      topStuds:
        kind === 'tile'
          ? []
          : shape === 'slope'
            ? connections.topStuds.filter((site) => site.z === depth - 1)
            : connections.topStuds,
    },
  };
}

function architecturalPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  family: 'arch' | 'baseplate' | 'cone' | 'door' | 'window',
  options: Partial<
    Pick<
      Part,
      'connections' | 'ldrawRotation' | 'ldrawCenter' | 'ldrawBaseY' | 'flippable' | 'hangs'
    >
  > = {},
): Part {
  const grid =
    Number.isInteger(width) && Number.isInteger(depth)
      ? rectangularConnections(width, depth)
      : { topStuds: [], bottomReceivers: [] };
  const connections =
    family === 'baseplate'
      ? { topStuds: grid.topStuds, bottomReceivers: [] }
      : family === 'arch'
        ? {
            topStuds: grid.topStuds,
            bottomReceivers: grid.bottomReceivers.filter(
              (site) => site.z === 0 || site.z === depth - 1,
            ),
          }
        : grid;
  return {
    id,
    name,
    width,
    depth,
    height,
    kind: family === 'baseplate' ? 'plate' : 'brick',
    family,
    shape: family,
    ldrawRotation: family === 'cone' || width === depth ? 0 : 90,
    connections,
    ...options,
  };
}

function detailPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  kind: Part['kind'] = 'brick',
  connections?: Part['connections'],
): Part {
  return {
    ...basicPart(id, name, width, depth, height, kind),
    family: 'detail',
    shape: 'detail',
    ...(connections ? { connections } : {}),
  };
}

function sculptedPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  family: 'detail' | 'foliage' | 'slope' | 'round' | 'arch',
  options: Partial<
    Pick<
      Part,
      | 'connections'
      | 'ldrawRotation'
      | 'ldrawCenter'
      | 'ldrawBaseY'
      | 'kind'
      | 'shape'
      | 'bars'
      | 'clips'
      | 'sideStuds'
      | 'hinge'
      | 'rests'
      | 'yawable'
      | 'trackEnds'
      | 'bodies'
      | 'flexible'
      | 'sheet'
    >
  > = {},
): Part {
  return {
    id,
    name,
    width,
    depth,
    height,
    kind: 'brick',
    family,
    shape: family,
    clearance: 'reserved',
    ldrawRotation: 0,
    connections: { topStuds: [], bottomReceivers: [] },
    ...options,
  };
}

/** Cells at the given [x, z] positions in the unrotated footprint. */
function cells(positions: readonly (readonly [number, number])[]): ConnectionSite[] {
  return positions.map(([x, z]) => ({ x, z }));
}

/** Cells row by row from the front: each row is an inclusive [from, to] run of x, or null. */
function spans(...rows: readonly (readonly [number, number] | null)[]): ConnectionSite[] {
  return rows.flatMap((row, z) =>
    row
      ? Array.from({ length: row[1] - row[0] + 1 }, (_, index) => ({
          x: row[0] + index,
          z,
        }))
      : [],
  );
}

/**
 * A piece whose outline is not a full rectangle: corner, wedge, rounded and macaroni tiles,
 * plates and bricks. It reserves its whole envelope, and connects only on the cells its LDraw
 * mesh covers, measured from the mesh rather than inferred from the grid. Full circles keep the
 * round shape; the rest bear load only at their studs and receivers.
 */
function contouredPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  kind: Part['kind'],
  family: 'detail' | 'round' | 'arch' | 'slope',
  connections: { top?: ConnectionSite[]; bottom: ConnectionSite[] },
  options: Partial<
    Pick<Part, 'ldrawCenter' | 'ldrawBaseY' | 'shape' | 'bars' | 'clips' | 'sheet'>
  > = {},
): Part {
  return sculptedPart(id, name, width, depth, height, family, {
    kind,
    shape: 'detail',
    connections: {
      topStuds: connections.top ?? [],
      bottomReceivers: connections.bottom,
    },
    ...options,
  });
}

/** A curved slope: smooth but for any studs on its high rear end, held off its thin front lip. */
function curvedSlopePart(
  id: string,
  name: string,
  width: number,
  depth: number,
  studRows = 0,
  ldrawCenter?: Part['ldrawCenter'],
): Part {
  const row = [0, width - 1] as const;
  return sculptedPart(id, name, width, depth, 3, 'slope', {
    ...(ldrawCenter ? { ldrawCenter } : {}),
    connections: {
      topStuds: spans(
        ...Array.from({ length: depth }, (_, z) => (z >= depth - studRows ? row : null)),
      ),
      bottomReceivers: spans(null, ...Array.from({ length: depth - 1 }, () => row)),
    },
  });
}

function roofPart(
  id: string,
  name: string,
  width: number,
  depth: number,
  height: number,
  inverted = false,
): Part {
  const grid = rectangularConnections(width, depth);
  const rear = grid.topStuds.filter((site) => site.z === depth - 1);
  return sculptedPart(id, name, width, depth, height, 'slope', {
    shape: inverted ? 'inverted-slope' : 'slope',
    ldrawCenter: { x: 0, z: -(depth - 1) * 10 },
    connections: {
      topStuds: inverted ? grid.topStuds : rear,
      bottomReceivers: inverted ? rear : grid.bottomReceivers,
    },
  });
}

/**
 * A brick with studs on one side. The reserved half stud in front of the body takes the side
 * studs, which stand 14 LDU up on the body's face; only the plain brick height places them.
 */
function sideStudPart(id: string, name: string, depth: number, height = 3): Part {
  const sites = rectangularConnections(1, depth).topStuds.map(({ z }) => ({
    x: 0.5,
    z,
  }));
  return {
    ...sculptedPart(id, name, 1.5, depth, height, 'detail', {
      ldrawRotation: 90,
      ldrawCenter: { x: 0, z: -5 },
      connections: { topStuds: sites, bottomReceivers: sites },
    }),
    ...(height === 3
      ? {
          sideStuds: sites.map(({ z }) => ({
            x: 0.5,
            y: 1.75,
            z: z + 0.5,
            facing: '-x' as const,
          })),
        }
      : {}),
  };
}

function coneConnections(width: number, topWidth: number): Part['connections'] {
  const topStuds = rectangularConnections(topWidth, topWidth).topStuds.map((site) => ({
    x: site.x + (width - topWidth) / 2,
    z: site.z + (width - topWidth) / 2,
  }));
  return {
    topStuds,
    bottomReceivers: rectangularConnections(width, width).bottomReceivers.filter(
      (site) => Math.hypot(site.x + 0.5 - width / 2, site.z + 0.5 - width / 2) < width / 2,
    ),
  };
}

// Track geometry, in LDU in the parts' own frames: rails run along x, 160 wide.
const TRACK_WIDTH = 160;

const CURVE_RADIUS = 800;

const CURVE_HALF = 11.25;

const STRAIGHT_ENDS: readonly TrackModelEnd[] = [
  { x: -160, z: 0, angle: 180 },
  { x: 160, z: 0, angle: 0 },
];

/**
 * The 9V curve's middle is on its centre line (z = 0) and it bends towards -z: its ends lie
 * R(1 - cos 11.25) = 15.4 LDU to -z on the chord's ends, each leading 11.25 degrees round.
 */
const CURVE_DIP = -CURVE_RADIUS * (1 - Math.cos(radians(CURVE_HALF)));

const CURVE_ENDS: readonly TrackModelEnd[] = [
  { x: -CURVE_RADIUS * Math.sin(radians(CURVE_HALF)), z: CURVE_DIP, angle: 180 + CURVE_HALF },
  { x: CURVE_RADIUS * Math.sin(radians(CURVE_HALF)), z: CURVE_DIP, angle: -CURVE_HALF },
];

/** The curve as four straight boxes along its arc. */
const CURVE_BODIES: readonly ModelBody[] = [0, 1, 2, 3].map((index) => {
  const step = (2 * CURVE_HALF) / 4;
  const turn = -CURVE_HALF + step * (index + 0.5);
  return {
    x: CURVE_RADIUS * Math.sin(radians(turn)),
    z: -CURVE_RADIUS * (1 - Math.cos(radians(turn))),
    length: 2 * CURVE_RADIUS * Math.sin(radians(step / 2)),
    width: TRACK_WIDTH,
    angle: -turn,
  };
});

/**
 * A 9V switch's route is 32 studs long, ends at x = -320 and 320; its branch leaves 22.5 degrees off
 * the route at (326, 259) to -z (right) or +z (left), the end measured from the model to a few LDU.
 */
function switchEnds(sign: 1 | -1): readonly TrackModelEnd[] {
  return [
    { x: -320, z: 0, angle: 180 },
    { x: 320, z: 0, angle: 0 },
    { x: 326, z: sign * 259, angle: sign * 22.5 },
  ];
}

/** The route as one box, the branch as boxes along its centre line, which runs from the route. */
function switchBodies(sign: 1 | -1): readonly ModelBody[] {
  const line: [number, number][] = [
    [-170, 0],
    [-40, -63],
    [80, -134],
    [200, -208],
    [326, -259],
  ].map(([x, z]) => [x!, sign * -z!]);
  const boxes = line.slice(1).map(([x, z], index) => {
    const [x0, z0] = line[index]!;
    return {
      x: (x0 + x!) / 2,
      z: (z0 + z!) / 2,
      length: Math.hypot(x! - x0, z! - z0),
      width: TRACK_WIDTH,
      angle: (Math.atan2(z! - z0, x! - x0) * 180) / Math.PI,
    };
  });
  return [{ x: 0, z: 0, length: 640, width: TRACK_WIDTH, angle: 0 }, ...boxes];
}

const HAND_PARTS: readonly Part[] = [
  {
    id: '3001',
    name: 'Brick 2 x 4',
    width: 2,
    depth: 4,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 4),
  },
  {
    id: '3003',
    name: 'Brick 2 x 2',
    width: 2,
    depth: 2,
    height: 3,
    kind: 'brick',
    ldrawRotation: 0,
    connections: rectangularConnections(2, 2),
  },
  {
    id: '3004',
    name: 'Brick 1 x 2',
    width: 1,
    depth: 2,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 2),
  },
  {
    id: '3005',
    name: 'Brick 1 x 1',
    width: 1,
    depth: 1,
    height: 3,
    kind: 'brick',
    ldrawRotation: 0,
    connections: rectangularConnections(1, 1),
  },
  {
    id: '3622',
    name: 'Brick 1 x 3',
    width: 1,
    depth: 3,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 3),
  },
  {
    id: '3010',
    name: 'Brick 1 x 4',
    width: 1,
    depth: 4,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 4),
  },
  {
    id: '3009',
    name: 'Brick 1 x 6',
    width: 1,
    depth: 6,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 6),
  },
  {
    id: '3008',
    name: 'Brick 1 x 8',
    width: 1,
    depth: 8,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 8),
  },
  {
    id: '3002',
    name: 'Brick 2 x 3',
    width: 2,
    depth: 3,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 3),
  },
  {
    id: '2456',
    name: 'Brick 2 x 6',
    width: 2,
    depth: 6,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 6),
  },
  {
    id: '6111',
    name: 'Brick 1 x 10',
    width: 1,
    depth: 10,
    height: 3,
    kind: 'brick',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 10),
  },
  {
    id: '3020',
    name: 'Plate 2 x 4',
    width: 2,
    depth: 4,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 4),
  },
  {
    id: '3022',
    name: 'Plate 2 x 2',
    width: 2,
    depth: 2,
    height: 1,
    kind: 'plate',
    ldrawRotation: 0,
    connections: rectangularConnections(2, 2),
  },
  {
    id: '3024',
    name: 'Plate 1 x 1',
    width: 1,
    depth: 1,
    height: 1,
    kind: 'plate',
    ldrawRotation: 0,
    connections: rectangularConnections(1, 1),
  },
  {
    id: '3023b',
    name: 'Plate 1 x 2',
    width: 1,
    depth: 2,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 2),
  },
  {
    id: '3623',
    name: 'Plate 1 x 3',
    width: 1,
    depth: 3,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 3),
  },
  {
    id: '3710',
    name: 'Plate 1 x 4',
    width: 1,
    depth: 4,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 4),
  },
  {
    id: '3666',
    name: 'Plate 1 x 6',
    width: 1,
    depth: 6,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 6),
  },
  {
    id: '3460',
    name: 'Plate 1 x 8',
    width: 1,
    depth: 8,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(1, 8),
  },
  {
    id: '3021',
    name: 'Plate 2 x 3',
    width: 2,
    depth: 3,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 3),
  },
  {
    id: '3795',
    name: 'Plate 2 x 6',
    width: 2,
    depth: 6,
    height: 1,
    kind: 'plate',
    ldrawRotation: 90,
    connections: rectangularConnections(2, 6),
  },
  {
    id: '3070b',
    name: 'Tile 1 x 1',
    width: 1,
    depth: 1,
    height: 1,
    kind: 'tile',
    ldrawRotation: 0,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 1).bottomReceivers,
    },
  },
  {
    id: '3069b',
    name: 'Tile 1 x 2',
    width: 1,
    depth: 2,
    height: 1,
    kind: 'tile',
    ldrawRotation: 90,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 2).bottomReceivers,
    },
  },
  {
    id: '63864',
    name: 'Tile 1 x 3',
    width: 1,
    depth: 3,
    height: 1,
    kind: 'tile',
    ldrawRotation: 90,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 3).bottomReceivers,
    },
  },
  {
    id: '2431',
    name: 'Tile 1 x 4',
    width: 1,
    depth: 4,
    height: 1,
    kind: 'tile',
    ldrawRotation: 90,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
    },
  },
  {
    id: '3068b',
    name: 'Tile 2 x 2',
    width: 2,
    depth: 2,
    height: 1,
    kind: 'tile',
    ldrawRotation: 0,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(2, 2).bottomReceivers,
    },
  },
  {
    id: '87079',
    name: 'Tile 2 x 4',
    width: 2,
    depth: 4,
    height: 1,
    kind: 'tile',
    ldrawRotation: 90,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(2, 4).bottomReceivers,
    },
  },
  basicPart('6112', 'Brick 1 x 12', 1, 12, 3),
  basicPart('2465', 'Brick 1 x 16', 1, 16, 3),
  basicPart('3006', 'Brick 2 x 10', 2, 10, 3),
  basicPart('3007', 'Brick 2 x 8', 2, 8, 3),
  basicPart('2356', 'Brick 4 x 6', 4, 6, 3),
  basicPart('6212', 'Brick 4 x 10', 4, 10, 3),
  basicPart('4201', 'Brick 8 x 8', 8, 8, 3),
  basicPart('4202', 'Brick 4 x 12', 4, 12, 3),
  basicPart('4204', 'Brick 8 x 16', 8, 16, 3),
  basicPart('78329', 'Plate 1 x 5', 1, 5, 1, 'plate'),
  basicPart('4477', 'Plate 1 x 10', 1, 10, 1, 'plate'),
  basicPart('60479', 'Plate 1 x 12', 1, 12, 1, 'plate'),
  basicPart('3034', 'Plate 2 x 8', 2, 8, 1, 'plate'),
  basicPart('3832', 'Plate 2 x 10', 2, 10, 1, 'plate'),
  basicPart('2445', 'Plate 2 x 12', 2, 12, 1, 'plate'),
  basicPart('91988', 'Plate 2 x 14', 2, 14, 1, 'plate'),
  basicPart('4282', 'Plate 2 x 16', 2, 16, 1, 'plate'),
  basicPart('11212', 'Plate 3 x 3', 3, 3, 1, 'plate'),
  basicPart('3031', 'Plate 4 x 4', 4, 4, 1, 'plate'),
  basicPart('3032', 'Plate 4 x 6', 4, 6, 1, 'plate'),
  basicPart('3035', 'Plate 4 x 8', 4, 8, 1, 'plate'),
  basicPart('3030', 'Plate 4 x 10', 4, 10, 1, 'plate'),
  basicPart('3029', 'Plate 4 x 12', 4, 12, 1, 'plate'),
  basicPart('3958', 'Plate 6 x 6', 6, 6, 1, 'plate'),
  basicPart('3036', 'Plate 6 x 8', 6, 8, 1, 'plate'),
  basicPart('3033', 'Plate 6 x 10', 6, 10, 1, 'plate'),
  basicPart('3028', 'Plate 6 x 12', 6, 12, 1, 'plate'),
  basicPart('3456', 'Plate 6 x 14', 6, 14, 1, 'plate'),
  basicPart('3027', 'Plate 6 x 16', 6, 16, 1, 'plate'),
  basicPart('41539', 'Plate 8 x 8', 8, 8, 1, 'plate'),
  basicPart('92438', 'Plate 8 x 16', 8, 16, 1, 'plate'),
  basicPart('91405', 'Plate 16 x 16', 16, 16, 1, 'plate'),
  basicPart('26603', 'Tile 2 x 3', 2, 3, 1, 'tile'),
  basicPart('6636', 'Tile 1 x 6', 1, 6, 1, 'tile'),
  basicPart('4162', 'Tile 1 x 8', 1, 8, 1, 'tile'),
  basicPart('69729', 'Tile 2 x 6', 2, 6, 1, 'tile'),
  basicPart('1751', 'Tile 4 x 4', 4, 4, 1, 'tile'),
  basicPart('6934', 'Tile 3 x 6', 3, 6, 1, 'tile'),
  basicPart('8165', 'Tile 4 x 8', 4, 8, 1, 'tile'),
  basicPart('6320', 'Tile 6 x 8', 6, 8, 1, 'tile'),
  basicPart('48288', 'Tile 8 x 16', 8, 16, 1, 'tile'),
  basicPart('14716', 'Brick 1 x 1 x 3', 1, 1, 9),
  basicPart('2453b', 'Brick 1 x 1 x 5', 1, 1, 15),
  basicPart('3245c', 'Brick 1 x 2 x 2', 1, 2, 6),
  basicPart('2454b', 'Brick 1 x 2 x 5', 1, 2, 15),
  basicPart('49311', 'Brick 1 x 4 x 3', 1, 4, 9),
  basicPart('3754', 'Brick 1 x 6 x 5', 1, 6, 15),
  basicPart('39266', 'Brick 1 x 5 x 2', 1, 5, 6),
  basicPart('30145', 'Brick 2 x 2 x 3', 2, 2, 9),
  basicPart('30144', 'Brick 2 x 4 x 3', 2, 4, 9),
  basicPart('6213', 'Brick 2 x 6 x 3', 2, 6, 9),
  basicPart('3040b', 'Slope 45 2 x 1', 1, 2, 3, 'brick', 'slope'),
  basicPart('3039', 'Slope 45 2 x 2', 2, 2, 3, 'brick', 'slope'),
  basicPart('3038', 'Slope 45 2 x 3', 3, 2, 3, 'brick', 'slope'),
  basicPart('3037', 'Slope 45 2 x 4', 4, 2, 3, 'brick', 'slope'),
  basicPart('3062b', 'Round brick 1 x 1', 1, 1, 3, 'brick', 'round'),
  basicPart('3941', 'Round brick 2 x 2', 2, 2, 3, 'brick', 'round'),
  basicPart('6141', 'Round plate 1 x 1', 1, 1, 1, 'plate', 'round'),
  basicPart('4032a', 'Round plate 2 x 2', 2, 2, 1, 'plate', 'round'),
  basicPart('98138', 'Round tile 1 x 1', 1, 1, 1, 'tile', 'round'),
  basicPart('14769', 'Round tile 2 x 2', 2, 2, 1, 'tile', 'round'),
  detailPart('98283', 'Masonry brick 1 x 2', 1, 2, 3),
  detailPart('15533', 'Masonry brick 1 x 4', 1, 4, 3),
  detailPart('2877', 'Brick 1 x 2 with grille', 1, 2, 3),
  detailPart('4216', 'Brick 1 x 2 with groove', 1, 2, 3),
  sculptedPart('30136', 'Log brick 1 x 2', 1, 2, 3, 'detail', {
    ldrawRotation: 90,
    connections: rectangularConnections(1, 2),
  }),
  sculptedPart('30137', 'Log brick 1 x 4', 1, 4, 3, 'detail', {
    ldrawRotation: 90,
    connections: rectangularConnections(1, 4),
  }),
  {
    // The stud stands on a face recessed 4 LDU above a lip, 14 LDU up: a tile on it sits on the
    // lip, half a plate proud of the wall.
    ...detailPart('4070', 'Headlight brick 1 x 1', 1, 1, 3),
    sideStuds: [{ x: 0.5, y: 1.75, z: 0.2, facing: '-z' }],
  },
  sculptedPart('2357', 'Corner brick 2 x 2', 2, 2, 3, 'detail', {
    ldrawCenter: { x: 10, z: 10 },
    connections: {
      topStuds: [
        { x: 0, z: 0 },
        { x: 1, z: 0 },
        { x: 0, z: 1 },
      ],
      bottomReceivers: [
        { x: 0, z: 0 },
        { x: 1, z: 0 },
        { x: 0, z: 1 },
      ],
    },
  }),
  sideStudPart('87087', 'Brick 1 x 1 with side stud', 1),
  sideStudPart('11211', 'Brick 1 x 2 with side studs', 2),
  sideStudPart('30414', 'Brick 1 x 4 with side studs', 4),
  sideStudPart('22885', 'Brick 1 x 2 x 1 2/3 with side studs', 2, 5),
  detailPart('2412b', 'Grille tile 1 x 2', 1, 2, 1, 'tile'),
  detailPart('3794b', 'Jumper plate 1 x 2', 1, 2, 1, 'plate', {
    topStuds: [{ x: 0, z: 0.5 }],
    bottomReceivers: rectangularConnections(1, 2).bottomReceivers,
  }),
  detailPart('87580', 'Jumper plate 2 x 2', 2, 2, 1, 'plate', {
    topStuds: [{ x: 0.5, z: 0.5 }],
    bottomReceivers: rectangularConnections(2, 2).bottomReceivers,
  }),
  detailPart('25269', 'Quarter-round corner tile 1 x 1', 1, 1, 1, 'tile'),
  detailPart('24246', 'Rounded-end tile 1 x 1', 1, 1, 1, 'tile'),
  detailPart('60581', 'Wall panel 1 x 4 x 3', 1, 4, 9),
  detailPart('59349', 'Wall panel 1 x 6 x 5', 1, 6, 15),
  detailPart('3185', 'Lattice railing 1 x 4 x 2', 1, 4, 6, 'brick', {
    topStuds: [],
    bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
  }),
  detailPart('3633', 'Lattice railing 1 x 4 x 1', 1, 4, 3, 'brick', {
    topStuds: [],
    bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
  }),
  detailPart('33303', 'Picket fence 1 x 4 x 2', 1, 4, 6, 'brick', {
    topStuds: [],
    bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
  }),
  detailPart('30055', 'Spindled balustrade 1 x 4 x 2', 1, 4, 6, 'brick', {
    topStuds: [
      { x: 0, z: 0 },
      { x: 0, z: 3 },
    ],
    bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
  }),
  roofPart('4286', 'Slope 33 3 x 1', 1, 3, 3),
  roofPart('3298', 'Slope 33 3 x 2', 2, 3, 3),
  roofPart('4161', 'Slope 33 3 x 3', 3, 3, 3),
  roofPart('3297', 'Slope 33 3 x 4', 4, 3, 3),
  roofPart('30363', 'Slope 18 4 x 2', 2, 4, 3),
  roofPart('4460b', 'Slope 75 2 x 1 x 3', 1, 2, 9),
  roofPart('3678b', 'Slope 65 2 x 2 x 2', 2, 2, 6),
  roofPart('3660a', 'Inverted slope 45 2 x 2', 2, 2, 3, true),
  roofPart('3665a', 'Inverted slope 45 2 x 1', 1, 2, 3, true),
  roofPart('3747b', 'Inverted slope 33 3 x 2', 2, 3, 3, true),
  sculptedPart('54200', 'Cheese slope 1 x 1', 1, 1, 2, 'slope', {
    ldrawBaseY: 0,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 1).bottomReceivers,
    },
  }),
  sculptedPart('85984', 'Cheese slope 1 x 2', 2, 1, 2, 'slope', {
    ldrawBaseY: 0,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(2, 1).bottomReceivers,
    },
  }),
  sculptedPart('35464', 'Roof ridge slope 1 x 1 double', 1, 1, 2, 'slope', {
    ldrawBaseY: 0,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 1).bottomReceivers,
    },
  }),
  sculptedPart('11477', 'Curved slope 2 x 1', 1, 2, 2, 'slope', {
    ldrawBaseY: 0,
    connections: { topStuds: [], bottomReceivers: [{ x: 0, z: 1 }] },
  }),
  sculptedPart('15068', 'Curved slope 2 x 2', 2, 2, 2, 'slope', {
    ldrawBaseY: 0,
    connections: {
      topStuds: [],
      bottomReceivers: [
        { x: 0, z: 1 },
        { x: 1, z: 1 },
      ],
    },
  }),
  sculptedPart('50950', 'Curved slope 3 x 1', 1, 3, 3, 'slope', {
    connections: {
      topStuds: [],
      bottomReceivers: [
        { x: 0, z: 1 },
        { x: 0, z: 2 },
      ],
    },
  }),
  sculptedPart('6091', 'Curved-top brick 2 x 1 x 1 1/3', 1, 2, 4, 'slope', {
    ldrawCenter: { x: 0, z: -10 },
    connections: { topStuds: [], bottomReceivers: [{ x: 0, z: 1 }] },
  }),
  {
    ...basicPart('60474', 'Round plate 4 x 4 with hole', 4, 4, 1, 'plate', 'round'),
    clearance: 'reserved',
    connections: {
      topStuds: rectangularConnections(4, 4).topStuds.filter(
        (site) => Math.hypot(site.x - 1.5, site.z - 1.5) < 2,
      ),
      bottomReceivers: rectangularConnections(4, 4).bottomReceivers.filter(
        (site) => Math.hypot(site.x - 1.5, site.z - 1.5) < 2,
      ),
    },
  },
  basicPart('4150', 'Round tile 2 x 2 with cross underside', 2, 2, 1, 'tile', 'round'),
  sculptedPart('18674', 'Round jumper plate 2 x 2', 2, 2, 1, 'detail', {
    kind: 'plate',
    connections: {
      topStuds: [{ x: 0.5, z: 0.5 }],
      bottomReceivers: rectangularConnections(2, 2).bottomReceivers,
    },
  }),
  sculptedPart('3470', 'Foliage: oval tree', 5, 5, 18, 'foliage', {
    ldrawBaseY: 8,
    connections: { topStuds: [], bottomReceivers: [{ x: 2, z: 2 }] },
  }),
  sculptedPart('3471', 'Foliage: pyramidal evergreen tree', 5, 5, 20, 'foliage', {
    ldrawBaseY: 8,
    connections: { topStuds: [], bottomReceivers: [{ x: 2, z: 2 }] },
  }),
  sculptedPart('6064', 'Foliage: bush', 4, 4, 14.5, 'foliage', {
    ldrawBaseY: 0,
    connections: { topStuds: [], bottomReceivers: [{ x: 1.5, z: 1.5 }] },
  }),
  sculptedPart('30093', 'Foliage: tall grass', 4, 1, 14, 'foliage', {
    ldrawBaseY: 8,
    connections: { topStuds: [], bottomReceivers: [{ x: 1.5, z: 0 }] },
  }),
  sculptedPart('2417', 'Foliage: large leaf canopy 6 x 5', 5, 6, 1, 'foliage', {
    kind: 'plate',
    ldrawCenter: { x: 0, z: -10 },
    connections: {
      topStuds: [
        [4, 5],
        [3, 5],
        [1, 5],
        [0, 5],
        [4, 4],
        [0, 4],
        [4, 3],
        [2, 3],
        [0, 3],
        [3, 2],
        [1, 2],
        [3, 1],
        [1, 1],
        [2, 0],
      ].map(([x, z]) => ({ x, z })),
      bottomReceivers: [
        [4, 5],
        [0, 5],
        [4, 3],
        [2, 3],
        [0, 3],
        [2, 0],
      ].map(([x, z]) => ({ x, z })),
    },
  }),
  sculptedPart('32607', 'Foliage: three-leaf sprig', 2, 2, 1, 'foliage', {
    kind: 'plate',
    ldrawCenter: { x: 10, z: -10 },
    connections: {
      topStuds: [{ x: 0, z: 1 }],
      bottomReceivers: [{ x: 0, z: 1 }],
    },
  }),
  sculptedPart('24866', 'Foliage: five-petal flower', 2, 2, 1, 'foliage', {
    kind: 'plate',
    connections: {
      topStuds: [{ x: 0.5, z: 0.5 }],
      bottomReceivers: [{ x: 0.5, z: 0.5 }],
    },
  }),
  sculptedPart('4727', 'Foliage: flower leaves 2 x 2', 2, 2, 3, 'foliage', {
    connections: {
      topStuds: [{ x: 0.5, z: 0.5 }],
      bottomReceivers: [{ x: 0.5, z: 0.5 }],
    },
  }),
  sculptedPart('30176', 'Foliage: bamboo leaves', 4, 4, 3, 'foliage', {
    ldrawCenter: { x: 20, z: 0 },
    connections: { topStuds: [], bottomReceivers: [{ x: 0.5, z: 1.5 }] },
  }),
  sculptedPart('6255', 'Foliage: three large leaves', 5, 5, 6, 'foliage', {
    ldrawBaseY: 16,
    ldrawCenter: { x: 0, z: 10 },
    connections: { topStuds: [], bottomReceivers: [{ x: 2, z: 1.5 }] },
  }),
  architecturalPart('3659', 'Arch 1 x 4', 1, 4, 3, 'arch'),
  architecturalPart('4490', 'Arch 1 x 3', 1, 3, 3, 'arch'),
  architecturalPart('6182', 'Arch 1 x 4 x 2', 1, 4, 6, 'arch'),
  architecturalPart('3307', 'Arch 1 x 6 x 2', 1, 6, 6, 'arch'),
  architecturalPart('3308', 'Arch 1 x 8 x 2', 1, 8, 6, 'arch'),
  architecturalPart('92950', 'Raised arch 1 x 6', 1, 6, 3, 'arch'),
  // Its opening is a half circle two studs round from the base, which a half-round window fills.
  architecturalPart('15254', 'Arch 1 x 6 x 2, thin top', 1, 6, 6, 'arch'),
  architecturalPart('3455', 'Arch 1 x 6', 1, 6, 3, 'arch'),
  // Where the top steps down at the ends, only the studs on the top plane count as mounting
  // sites; the stepped ones are lower than the part's top.
  architecturalPart('6108', 'Arch 1 x 12 x 3, stepped ends', 1, 12, 9, 'arch', {
    connections: {
      topStuds: spans(null, null, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], ...Array(10).fill(null), [0, 0]),
    },
  }),
  // The curved tops carry two studs at the crown.
  architecturalPart('6183', 'Arch 1 x 6 x 2, curved top', 1, 6, 6, 'arch', {
    connections: {
      topStuds: spans(null, null, [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], null, null, null, null, [0, 0]),
    },
  }),
  architecturalPart('6184', 'Arch 1 x 12 x 5, curved top', 1, 12, 15, 'arch', {
    connections: {
      topStuds: spans(null, null, null, null, null, [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], ...Array(10).fill(null), [0, 0]),
    },
  }),
  architecturalPart('12939', 'Arch 1 x 6 x 2, very thin top', 1, 6, 6, 'arch'),
  architecturalPart('30528', 'Arch 1 x 8 x 6', 1, 8, 18, 'arch', {
    connections: {
      topStuds: spans(null, null, [0, 0], [0, 0], [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], ...Array(6).fill(null), [0, 0]),
    },
  }),
  // Raised arches keep their studs on the flat middle and step down at the ends.
  architecturalPart('16577', 'Arch 1 x 8 x 2, raised', 1, 8, 6, 'arch'),
  architecturalPart('14707', 'Arch 1 x 12 x 3, raised', 1, 12, 9, 'arch', {
    connections: {
      topStuds: spans(null, null, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], ...Array(10).fill(null), [0, 0]),
    },
  }),
  architecturalPart('18838', 'Arch 1 x 12 x 3, raised, with ribs', 1, 12, 9, 'arch', {
    connections: {
      topStuds: spans(null, null, [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]),
      bottomReceivers: spans([0, 0], ...Array(10).fill(null), [0, 0]),
    },
  }),
  architecturalPart('4743', 'Arch 2 x 8 x 3', 2, 8, 9, 'arch'),
  // Ornamented arches carry studs on the two end pillars and one row along the top.
  architecturalPart('2145', 'Arch 2 x 6 x 5, ornamented', 2, 6, 15, 'arch', {
    connections: {
      topStuds: spans([0, 1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 1]),
      bottomReceivers: spans([0, 1], null, null, null, null, [0, 1]),
    },
  }),
  architecturalPart('19063', 'Arch 3 x 6 x 5, ornamented', 3, 6, 15, 'arch', {
    ldrawCenter: { x: 0, z: 20 },
    connections: {
      topStuds: spans([0, 2], [0, 0], [0, 0], [0, 0], [0, 0], [0, 2]),
      bottomReceivers: spans([0, 2], null, null, null, null, [0, 2]),
    },
  }),
  architecturalPart('30613', 'Arch 3 x 6 x 5, ornamented, hollow stud', 3, 6, 15, 'arch', {
    ldrawCenter: { x: 0, z: 20 },
    connections: {
      topStuds: spans([0, 2], [0, 0], [0, 0], [0, 0], [0, 0], [0, 2]),
      bottomReceivers: spans([0, 2], null, null, null, null, [0, 2]),
    },
  }),
  architecturalPart('3865', 'Baseplate 8 x 16', 8, 16, 0.5, 'baseplate'),
  architecturalPart('3867', 'Baseplate 16 x 16', 16, 16, 0.5, 'baseplate'),
  architecturalPart('4589', 'Cone 1 x 1', 1, 1, 3, 'cone', {
    connections: coneConnections(1, 1),
  }),
  architecturalPart('3942c', 'Cone 2 x 2 x 2, open stud', 2, 2, 6, 'cone', {
    connections: coneConnections(2, 1),
  }),
  architecturalPart('3943b', 'Cone 4 x 4 x 2, axle hole', 4, 4, 6, 'cone', {
    connections: coneConnections(4, 2),
  }),
  architecturalPart('6233', 'Cone 3 x 3 x 2', 3, 3, 6, 'cone', {
    connections: coneConnections(3, 2),
  }),
  architecturalPart('3193a', 'Door 1 x 3 x 4, left hinge', 1.5, 3, 12, 'door', {
    hangs: 'hinge-stud',
    ldrawRotation: 0,
    ldrawCenter: { x: 5, z: 20 },
    connections: {
      topStuds: [{ x: 0, z: 0 }],
      bottomReceivers: [{ x: 0, z: 0 }],
    },
  }),
  architecturalPart('3192a', 'Door 1 x 3 x 4, right hinge', 1.5, 3, 12, 'door', {
    hangs: 'hinge-stud',
    ldrawRotation: 0,
    ldrawCenter: { x: -5, z: 20 },
    connections: {
      topStuds: [{ x: 0.5, z: 0 }],
      bottomReceivers: [{ x: 0.5, z: 0 }],
    },
  }),
  architecturalPart('3861c', 'Door 1 x 4 x 5, reinforced hinge', 1.5, 4, 15, 'door', {
    ldrawRotation: 0,
    ldrawCenter: { x: -5, z: 30 },
    connections: {
      topStuds: [{ x: 0.5, z: 0 }],
      bottomReceivers: [{ x: 0.5, z: 0 }],
    },
  }),
  architecturalPart('3579', 'Door frame 1 x 3 x 4', 1, 3, 12, 'door'),
  architecturalPart('60596', 'Door frame 1 x 4 x 6', 1, 4, 18, 'door', {
    connections: {
      topStuds: [
        { x: 0, z: 1 },
        { x: 0, z: 2 },
      ],
      bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
    },
  }),
  // Hung on pins in the 1 x 4 x 6 frame's hinge holes, which sit 2 LDU past the end stud and
  // 5 LDU behind the frame's centre line, so the leaf stands half a stud proud of the frame.
  architecturalPart('60616a', 'Door 1 x 4 x 6, smooth', 1.5, 4, 18, 'door', {
    hangs: 'hinge-pins',
    ldrawCenter: { x: 32, z: 0 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('60623', 'Door 1 x 4 x 6 with 4 panes', 1.5, 4, 18, 'door', {
    hangs: 'hinge-pins',
    ldrawCenter: { x: 32, z: 0 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('60592', 'Window frame 1 x 2 x 2', 1, 2, 6, 'window'),
  // Glass shares its frame's native origin and cells; the frame's groove holds it.
  architecturalPart('60601', 'Glass for window 1 x 2 x 2', 1, 2, 6, 'window', {
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('60593', 'Window frame 1 x 2 x 3', 1, 2, 9, 'window'),
  architecturalPart('60602', 'Glass for window 1 x 2 x 3', 1, 2, 9, 'window', {
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('4035', 'Window 1 x 2 x 3', 1, 2, 9, 'window'),
  architecturalPart('60594', 'Window frame 1 x 4 x 3', 1, 4, 9, 'window', {
    connections: {
      topStuds: [
        { x: 0, z: 1 },
        { x: 0, z: 2 },
      ],
      bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
    },
  }),
  // Hung on side pins in the frame's top holes, 5 LDU down and 3.5 LDU behind its origin.
  architecturalPart('86210', 'Glass for window 1 x 4 x 3, opening', 1, 4, 9, 'window', {
    ldrawCenter: { x: 0, z: -3.5 },
    ldrawBaseY: 67,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // Hung by its corner pins in the pockets at either end of the 1 x 4 x 3 frame, in place of
  // its glass: native pin at frame-local (-33, 4, 3.5), the pane reaching 31.5 LDU along -z.
  // The pane for the other end is the same one upside down.
  architecturalPart('60607', 'Window pane 1 x 2 x 3, latticed', 1, 2, 9, 'window', {
    hangs: 'corner-pins',
    ldrawRotation: 0,
    ldrawCenter: { x: -3.5, z: -13 },
    ldrawBaseY: 68,
    flippable: true,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // The older mould of the same pane (60607 adds reinforced joints), hung the same way.
  architecturalPart('2529', 'Window pane 1 x 2 x 3, latticed (older)', 1, 2, 9, 'window', {
    hangs: 'corner-pins',
    ldrawRotation: 0,
    ldrawCenter: { x: -3.5, z: -13 },
    ldrawBaseY: 68,
    flippable: true,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // The same hanging, with two glazing bars across instead of a lattice: a pair makes a grid.
  architecturalPart('60608', 'Window pane 1 x 2 x 3, two bars', 1, 2, 9, 'window', {
    hangs: 'corner-pins',
    ldrawRotation: 0,
    ldrawCenter: { x: -3.5, z: -13 },
    ldrawBaseY: 68,
    flippable: true,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('57894', 'Window frame 1 x 4 x 6, three lights', 1, 4, 18, 'window', {
    connections: {
      topStuds: [
        { x: 0, z: 1 },
        { x: 0, z: 2 },
      ],
      bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
    },
  }),
  // Pinned into the frame's top holes, 4.5 LDU down and 3 LDU in front of its origin.
  architecturalPart('57895', 'Glass for window 1 x 4 x 6', 1, 4, 18, 'window', {
    ldrawCenter: { x: 0, z: 3 },
    ldrawBaseY: 139.5,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // A half-round fanlight with three radial bars: its native base is 8 LDU below the origin and
  // its curve, two studs round about the middle of the base, fills a 1 x 6 x 2 arch's opening.
  architecturalPart('20309', 'Window 1 x 4 x 1 2/3, half round', 1, 4, 5, 'window', {
    ldrawBaseY: 8,
    connections: {
      topStuds: [],
      bottomReceivers: rectangularConnections(1, 4).bottomReceivers,
    },
  }),
  architecturalPart('30044', 'Window 1 x 2 x 2 2/3, rounded top', 1, 2, 8, 'window'),
  architecturalPart('2493b', 'Window frame 1 x 4 x 5, hollow studs', 1, 4, 15, 'window'),
  architecturalPart('2494', 'Glass for window 1 x 4 x 5', 1, 4, 15, 'window', {
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  architecturalPart('3853', 'Window 1 x 4 x 3 with sill', 1.5, 5, 9, 'window', {
    ldrawCenter: { x: 0, z: -5 },
    connections: {
      topStuds: [
        { x: 0.5, z: 1.5 },
        { x: 0.5, z: 2.5 },
      ],
      bottomReceivers: [0.5, 1.5, 2.5, 3.5].map((z) => ({ x: 0.5, z })),
    },
  }),
  // Finishing tiles. Connection cells are those whose stud the mesh fully covers.
  basicPart('10202', 'Tile 6 x 6', 6, 6, 1, 'tile'),
  contouredPart(
    '14719',
    'Corner tile 2 x 2',
    2,
    2,
    1,
    'tile',
    'detail',
    {
      bottom: spans([0, 1], [0, 0]),
    },
    { ldrawCenter: { x: 10, z: 10 } },
  ),
  contouredPart('5091', 'Wedge tile 1 x 2, cut left', 2, 1, 1, 'tile', 'detail', {
    bottom: spans([0, 0]),
  }),
  contouredPart('5092', 'Wedge tile 1 x 2, cut right', 2, 1, 1, 'tile', 'detail', {
    bottom: spans([0, 0]),
  }),
  contouredPart('35787', 'Triangular tile 2 x 2', 2, 2, 1, 'tile', 'detail', {
    bottom: spans([0, 0]),
  }),
  contouredPart('22385', 'Tile 2 x 3 with angled end', 2, 3, 1, 'tile', 'detail', {
    bottom: spans(null, [0, 1], [0, 1]),
  }),
  contouredPart('1126', 'Tile 1 x 2 with rounded ends', 2, 1, 1, 'tile', 'round', {
    bottom: spans([0, 1]),
  }),
  contouredPart('5520', 'Tile 2 x 2 with rounded end', 2, 2, 1, 'tile', 'round', {
    bottom: spans(null, [0, 1]),
  }),
  contouredPart('66857', 'Tile 2 x 4 with rounded ends', 2, 4, 1, 'tile', 'round', {
    bottom: spans(null, [0, 1], [0, 1], null),
  }),
  // Macaroni tiles are a quarter ring one stud wide, held only at their two ends (and the
  // middle of the 4 x 4), with the inside corner left open.
  contouredPart(
    '27925',
    'Macaroni tile 2 x 2',
    2,
    2,
    1,
    'tile',
    'round',
    {
      bottom: spans([0, 0], [1, 1]),
    },
    { ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '79393',
    'Macaroni tile 3 x 3',
    3,
    3,
    1,
    'tile',
    'round',
    {
      bottom: spans([0, 0], null, [2, 2]),
    },
    { ldrawCenter: { x: 30, z: -30 } },
  ),
  contouredPart(
    '27507',
    'Macaroni tile 4 x 4',
    4,
    4,
    1,
    'tile',
    'round',
    {
      bottom: spans([0, 0], [2, 2], null, [3, 3]),
    },
    { ldrawCenter: { x: 40, z: -40 } },
  ),
  contouredPart(
    '67095',
    'Round tile 3 x 3',
    3,
    3,
    1,
    'tile',
    'round',
    {
      bottom: spans([1, 1], [0, 2], [1, 1]),
    },
    { shape: 'round' },
  ),
  contouredPart(
    '7212',
    'Round tile 6 x 6',
    6,
    6,
    1,
    'tile',
    'round',
    {
      bottom: spans([2, 3], [1, 4], [0, 5], [0, 5], [1, 4], [2, 3]),
    },
    { shape: 'round' },
  ),
  // Rounded plates and bricks: circles, half circles, quarter circles and macaroni corners.
  contouredPart('35480', 'Plate 1 x 2 with rounded ends', 2, 1, 1, 'plate', 'round', {
    top: spans([0, 1]),
    bottom: spans([0, 1]),
  }),
  contouredPart('77845', 'Plate 1 x 4 with rounded ends', 4, 1, 1, 'plate', 'round', {
    top: spans([0, 3]),
    bottom: spans([0, 3]),
  }),
  contouredPart('18980', 'Plate 2 x 6 with rounded corners', 6, 2, 1, 'plate', 'round', {
    top: spans([1, 4], [0, 5]),
    bottom: spans([1, 4], [0, 5]),
  }),
  contouredPart('7904', 'Quarter-circle plate 2 x 2', 2, 2, 1, 'plate', 'round', {
    top: spans([0, 0], [0, 1]),
    bottom: spans([0, 0], [0, 1]),
  }),
  contouredPart(
    '30357',
    'Round corner plate 3 x 3',
    3,
    3,
    1,
    'plate',
    'round',
    {
      top: spans([0, 2], [0, 2], [0, 1]),
      bottom: spans([0, 2], [0, 2], [0, 1]),
    },
    { ldrawCenter: { x: 20, z: 20 } },
  ),
  contouredPart('30565', 'Round corner plate 4 x 4', 4, 4, 1, 'plate', 'round', {
    top: spans([0, 0], [0, 2], [0, 2], [0, 3]),
    bottom: spans([0, 1], [0, 2], [0, 3], [0, 3]),
  }),
  contouredPart('6003', 'Round corner plate 6 x 6', 6, 6, 1, 'plate', 'round', {
    top: spans([0, 2], [0, 4], [0, 4], [0, 5], [0, 5], [0, 5]),
    bottom: spans([0, 3], [0, 4], [0, 5], [0, 5], [0, 5], [0, 5]),
  }),
  contouredPart('22888', 'Half-circle plate 4 x 8', 8, 4, 1, 'plate', 'round', {
    top: spans([3, 4], [1, 6], [1, 6], [0, 7]),
    bottom: spans([2, 5], [1, 6], [0, 7], [0, 7]),
  }),
  contouredPart(
    '11213',
    'Round plate 6 x 6',
    6,
    6,
    1,
    'plate',
    'round',
    {
      top: spans([2, 3], [1, 4], [0, 5], [0, 5], [1, 4], [2, 3]),
      bottom: spans([2, 3], [1, 4], [0, 5], [0, 5], [1, 4], [2, 3]),
    },
    { shape: 'round' },
  ),
  contouredPart(
    '74611',
    'Round plate 8 x 8',
    8,
    8,
    1,
    'plate',
    'round',
    {
      top: spans([3, 4], [1, 6], [1, 6], [0, 7], [0, 7], [1, 6], [1, 6], [3, 4]),
      bottom: spans([2, 5], [1, 6], [0, 7], [0, 7], [0, 7], [0, 7], [1, 6], [2, 5]),
    },
    { shape: 'round' },
  ),
  contouredPart(
    '85080',
    'Macaroni brick 2 x 2',
    2,
    2,
    3,
    'brick',
    'round',
    {
      top: spans([0, 0], [1, 1]),
      bottom: spans([0, 0], [1, 1]),
    },
    { ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '48092',
    'Macaroni brick 4 x 4',
    4,
    4,
    3,
    'brick',
    'round',
    {
      top: spans([0, 0], [2, 2], null, [3, 3]),
      bottom: spans([0, 0], [2, 2], null, [3, 3]),
    },
    { ldrawCenter: { x: 40, z: -40 } },
  ),
  contouredPart(
    '2577',
    'Round corner brick 4 x 4',
    4,
    4,
    3,
    'brick',
    'round',
    {
      top: spans([0, 0], [0, 2], [0, 2], [0, 3]),
      bottom: spans([0, 1], [0, 2], [0, 3], [0, 3]),
    },
    { ldrawCenter: { x: 40, z: -40 } },
  ),
  contouredPart(
    '47974',
    'Half-circle brick 4 x 8',
    8,
    4,
    3,
    'brick',
    'round',
    {
      top: spans([3, 4], [1, 6], [1, 6], [0, 7]),
      bottom: spans([2, 5], [1, 6], [0, 7], [0, 7]),
    },
    { ldrawCenter: { x: 0, z: -40 } },
  ),
  contouredPart(
    '87081',
    'Round brick 4 x 4',
    4,
    4,
    3,
    'brick',
    'round',
    {
      top: spans([1, 2], [0, 3], [0, 3], [1, 2]),
      bottom: spans([1, 2], [0, 3], [0, 3], [1, 2]),
    },
    { shape: 'round' },
  ),
  contouredPart('37352', 'Curved-top brick 1 x 2', 2, 1, 3, 'brick', 'round', {
    bottom: spans([0, 1]),
  }),
  contouredPart('6191', 'Curved-top brick 1 x 4 x 1 1/3', 4, 1, 4, 'brick', 'round', {
    bottom: spans([0, 3]),
  }),
  curvedSlopePart('24309', 'Curved slope 3 x 2', 2, 3),
  curvedSlopePart('61678', 'Curved slope 4 x 1', 1, 4),
  curvedSlopePart('93606', 'Curved slope 4 x 2', 2, 4),
  curvedSlopePart('42022', 'Curved slope 6 x 1', 1, 6, 2, { x: 0, z: -40 }),
  curvedSlopePart('44126', 'Curved slope 6 x 2', 2, 6, 2, { x: 0, z: -40 }),
  // Hipped roofs and towers: corner slopes, caps and steep spire roofs. Corner pieces have their
  // native origin at the stud of the corner they turn round.
  contouredPart(
    '3045',
    'Slope 45 2 x 2 outside corner',
    2,
    2,
    3,
    'brick',
    'slope',
    {
      top: spans(null, [0, 0]),
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'slope', ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '3046',
    'Slope 45 2 x 2 inside corner',
    2,
    2,
    3,
    'brick',
    'slope',
    {
      top: spans([0, 0], [0, 1]),
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'slope', ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '3043',
    'Slope 45 2 x 2 double ridge',
    2,
    2,
    3,
    'brick',
    'slope',
    {
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'slope' },
  ),
  contouredPart(
    '3048b',
    'Slope 45 1 x 2 triple ridge end',
    2,
    1,
    3,
    'brick',
    'slope',
    {
      bottom: spans([0, 1]),
    },
    { shape: 'slope' },
  ),
  contouredPart(
    '3675',
    'Slope 33 3 x 3 outside corner',
    3,
    3,
    3,
    'brick',
    'slope',
    {
      top: spans(null, null, [0, 0]),
      bottom: spans([0, 2], [0, 2], [0, 2]),
    },
    { shape: 'slope', ldrawCenter: { x: 20, z: -20 } },
  ),
  contouredPart(
    '99301',
    'Slope 33 3 x 3 inside corner',
    3,
    3,
    3,
    'brick',
    'slope',
    {
      top: spans([0, 0], [0, 0], [0, 2]),
      bottom: spans([0, 2], [0, 2], [0, 2]),
    },
    { shape: 'slope', ldrawCenter: { x: 20, z: -20 } },
  ),
  // An inverted corner stands on the single cell under its corner stud.
  contouredPart(
    '3676',
    'Inverted slope 45 2 x 2 outside corner',
    2,
    2,
    3,
    'brick',
    'slope',
    {
      top: spans([0, 1], [0, 1]),
      bottom: spans(null, [0, 0]),
    },
    { shape: 'inverted-slope', ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '3685',
    'Slope 75 2 x 2 x 3 outside corner',
    2,
    2,
    9,
    'brick',
    'slope',
    {
      top: spans(null, [0, 0]),
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'slope', ldrawCenter: { x: 10, z: -10 } },
  ),
  contouredPart(
    '3688',
    'Slope 75 2 x 2 x 2 pyramid',
    2,
    2,
    6,
    'brick',
    'slope',
    {
      top: [{ x: 0.5, z: 0.5 }],
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'slope' },
  ),
  contouredPart(
    '4740',
    'Inverted dish 2 x 2',
    2,
    2,
    1,
    'plate',
    'round',
    {
      top: [{ x: 0.5, z: 0.5 }],
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'round' },
  ),
  // A finial or spire needle: a 4-brick antenna on a one-plate round base. Its shaft is a bar
  // from the base to just under the rounded tip, so a flag can clip on anywhere up it.
  contouredPart(
    '3957a',
    'Antenna 1 x 1 x 4',
    1,
    1,
    12,
    'brick',
    'detail',
    {
      bottom: spans([0, 0]),
    },
    { ldrawBaseY: 8, bars: [{ from: [0.5, 1.5, 0.5], to: [0.5, 11.5, 0.5] }] },
  ),
  // Clips and bars, measured from the bar cylinders (4 LDU radius) in their meshes. Loose bars
  // stand on nothing: clips hold them, upright or mounted on their side to lie level.
  contouredPart(
    '30374',
    'Bar 4L',
    1,
    1,
    10,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawBaseY: 80,
      bars: [{ from: [0.5, 0, 0.5], to: [0.5, 10, 0.5] }],
    },
  ),
  contouredPart(
    '87994',
    'Bar 3L',
    1,
    1,
    7.5,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawBaseY: 60,
      bars: [{ from: [0.5, 0, 0.5], to: [0.5, 7.5, 0.5] }],
    },
  ),
  // The rest of the Bar category, measured from each mesh: rods with a bar to clip onto, bars
  // with studs or receivers, grilles, gates and fences. Only the clips of 11090 and 3628 grip;
  // the other clip, hub and ball-joint ends are not modelled, so those pieces stand on the
  // ground or on their studs.
  contouredPart(
    '11090',
    'Bar Tube with Clip',
    1,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 30, clips: [{ at: [0.5, 3.75, 0.5], axis: 'z' }] },
  ),
  contouredPart(
    '11216',
    'Bar Grille 13 x 17 with Studs and Tips',
    13,
    17,
    2,
    'plate',
    'detail',
    {
      top: cells([
        [1, 15],
        [3, 15],
        [5, 15],
        [7, 15],
        [9, 15],
        [11, 15],
        [1, 13],
        [3, 13],
        [5, 13],
        [7, 13],
        [9, 13],
        [11, 13],
        [1, 11],
        [3, 11],
        [5, 11],
        [7, 11],
        [9, 11],
        [11, 11],
        [1, 9],
        [3, 9],
        [5, 9],
        [7, 9],
        [9, 9],
        [11, 9],
        [1, 7],
        [3, 7],
        [5, 7],
        [7, 7],
        [9, 7],
        [11, 7],
        [1, 5],
        [3, 5],
        [5, 5],
        [7, 5],
        [9, 5],
        [11, 5],
        [1, 3],
        [3, 3],
        [5, 3],
        [7, 3],
        [9, 3],
        [11, 3],
        [1, 1],
        [3, 1],
        [5, 1],
        [7, 1],
        [9, 1],
        [11, 1],
      ]),
      bottom: cells([
        [1, 15],
        [3, 15],
        [5, 15],
        [7, 15],
        [9, 15],
        [11, 15],
        [1, 13],
        [3, 13],
        [5, 13],
        [7, 13],
        [9, 13],
        [11, 13],
        [1, 11],
        [3, 11],
        [5, 11],
        [7, 11],
        [9, 11],
        [11, 11],
        [1, 9],
        [3, 9],
        [5, 9],
        [7, 9],
        [9, 9],
        [11, 9],
        [1, 7],
        [3, 7],
        [5, 7],
        [7, 7],
        [9, 7],
        [11, 7],
        [1, 5],
        [3, 5],
        [5, 5],
        [7, 5],
        [9, 5],
        [11, 5],
        [1, 3],
        [3, 3],
        [5, 3],
        [7, 3],
        [9, 3],
        [11, 3],
        [1, 1],
        [3, 1],
        [5, 1],
        [7, 1],
        [9, 1],
        [11, 1],
      ]),
    },
    { ldrawBaseY: 8 },
  ),
  contouredPart(
    '15303',
    'Bar 1 x 8 with Round End',
    1,
    8,
    2,
    'plate',
    'detail',
    { bottom: [] },
    {
      ldrawCenter: { x: 0, z: -79.25 },
      ldrawBaseY: 8,
      bars: [{ from: [0.5, 1, 0.04], to: [0.5, 1, 7.96] }],
    },
  ),
  contouredPart(
    '21699',
    'Bar 4L Lightsaber Blade with Cross Bar 2L',
    2,
    1,
    10,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 0 },
  ),
  contouredPart(
    '22484',
    'Bar 2L with Ball Joint-8',
    1,
    2,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 1 }, ldrawBaseY: 8 },
  ),
  contouredPart(
    '23443',
    'Bar Tube with Handle',
    1,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 6 },
  ),
  contouredPart('23444', 'Bar 6 x 3 with 4 Studs', 6, 3, 1, 'plate', 'detail', {
    top: cells([
      [1, 2],
      [1, 0],
      [4, 2],
      [4, 0],
    ]),
    bottom: cells([
      [4, 0],
      [1, 0],
      [1, 2],
      [4, 2],
    ]),
  }),
  contouredPart('2486', 'Bar 1 x 8 x 2', 8, 1, 6, 'brick', 'detail', {
    top: cells([
      [6, 0],
      [1, 0],
    ]),
    bottom: cells([
      [6, 0],
      [1, 0],
    ]),
  }),
  contouredPart('2583', 'Bar 1 x 8 x 3', 8, 1, 9, 'brick', 'detail', {
    top: cells([
      [6, 0],
      [1, 0],
    ]),
    bottom: [],
  }),
  contouredPart(
    '2714b',
    'Bar 8L with Stop Rings and Pin - Flat End',
    1,
    1,
    20,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 18, bars: [{ from: [0.5, 2.25, 0.5], to: [0.5, 19.94, 0.5] }] },
  ),
  contouredPart(
    '2714a',
    'Bar 8L with Stop Rings and Pin - Rounded End',
    1,
    1,
    20,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 18, bars: [{ from: [0.5, 2.25, 0.5], to: [0.5, 19.94, 0.5] }] },
  ),
  contouredPart(
    '30095',
    'Bar 7 x 3 with Quadruple Clips',
    3,
    9,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 80 }, ldrawBaseY: 8 },
  ),
  contouredPart(
    '30359b',
    'Bar 1 x 8 with Brick 1 x 2 Curved Top End With Axlehole',
    1,
    8,
    3,
    'brick',
    'detail',
    {
      top: cells([
        [0, 0],
        [0, 6],
        [0, 7],
      ]),
      bottom: cells([[0, 0]]),
    },
    { ldrawCenter: { x: 0, z: -60 } },
  ),
  contouredPart(
    '30219',
    'Bar 16L with Hollow Studs, Towball and Slit',
    1,
    16,
    3,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawCenter: { x: 0, z: 53.85 },
      ldrawBaseY: 10,
      bars: [{ from: [0.5, 1.25, 0.11], to: [0.5, 1.25, 15.89] }],
    },
  ),
  contouredPart(
    '30359a',
    'Bar 1 x 8 with Brick 1 x 2 Curved Top End',
    1,
    8,
    3,
    'brick',
    'detail',
    {
      top: cells([
        [0, 0],
        [0, 6],
        [0, 7],
      ]),
      bottom: cells([[0, 0]]),
    },
    { ldrawCenter: { x: 0, z: -60 } },
  ),
  contouredPart(
    '3484',
    'Bar 1.5L with Clip Type 3',
    1,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 30 },
  ),
  contouredPart(
    '35365',
    'Bar 2.4 x 5.4 Round',
    6,
    3,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 8 },
  ),
  contouredPart(
    '35654',
    'Bar 1 x 4 x 2.5 Grille',
    4,
    1,
    6,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: -4.34 }, ldrawBaseY: 6 },
  ),
  contouredPart(
    '35366',
    'Bar 2.4 x 5.4 Square',
    6,
    3,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 8 },
  ),
  contouredPart(
    '3803',
    'Bar 1L Quadruple with 1L Peghole Hub',
    3,
    3,
    3,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 10 },
  ),
  contouredPart(
    '3628',
    'Bar 2L with Three Clips',
    2,
    1,
    7,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawBaseY: 4,
      clips: [
        { at: [1, 0.5, 0.5], axis: 'z' },
        { at: [0.5, 5.5, 0.5], axis: 'z' },
        { at: [1.5, 5.5, 0.5], axis: 'z' },
      ],
    },
  ),
  contouredPart(
    '4095',
    'Bar 6.6L with Stop',
    1,
    1,
    17,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 12, bars: [{ from: [0.5, 1.5, 0.5], to: [0.5, 16.5, 0.5] }] },
  ),
  contouredPart(
    '4042',
    'Bar Curved with Axle End and 2 Opposite Studs',
    1,
    6,
    17,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 51.16 }, ldrawBaseY: 20 },
  ),
  contouredPart(
    '3813',
    'Bar Pointed 1.1L with Towball',
    1,
    2,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 11.65 }, ldrawBaseY: 8 },
  ),
  contouredPart(
    '40942',
    'Bar 2 x 8 x 8 Sliding Grille',
    9,
    2,
    24,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: -10 }, ldrawBaseY: 96 },
  ),
  contouredPart('4083', 'Bar 1 x 4 x 2 with Studs', 4, 1, 6, 'brick', 'detail', {
    top: cells([
      [1, 0],
      [2, 0],
    ]),
    bottom: cells([
      [3, 0],
      [0, 0],
    ]),
  }),
  contouredPart(
    '42445',
    'Bar 12L with Plate 1 x 2 with Solid Studs and Hollow Stud',
    1,
    12,
    1,
    'plate',
    'detail',
    {
      top: cells([
        [0, 0],
        [0, 1],
      ]),
      bottom: [],
    },
  ),
  contouredPart(
    '48729a',
    'Bar 1.5L with Clip without Hole in Shaft',
    2,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 31 },
  ),
  contouredPart(
    '55529',
    'Bar 1.5L with Clip',
    2,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 31 },
  ),
  contouredPart(
    '6020',
    'Bar 7 x 3 with Double Clips',
    3,
    8,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 70 }, ldrawBaseY: 8 },
  ),
  contouredPart(
    '48723',
    'Bar 1L Quadruple with Axlehole Hub',
    3,
    3,
    3,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 14 },
  ),
  contouredPart(
    '48729b',
    'Bar 1.5L with Clip with Truncated Sides and Hole in Shaft',
    1,
    1,
    5,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 31 },
  ),
  contouredPart(
    '6190a',
    'Bar 1 x 3 with Stud Connectors',
    3,
    1,
    2,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 6 },
  ),
  contouredPart(
    '62113',
    'Bar 1 x 4 x 3 with End Protrusions',
    4,
    1,
    8,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 30 },
  ),
  contouredPart(
    '49546',
    'Bar 12L with Plate 1 x 2 with Solid Studs and Hollow Stud',
    1,
    12,
    1,
    'plate',
    'detail',
    {
      top: cells([
        [0, 0],
        [0, 1],
      ]),
      bottom: [],
    },
  ),
  contouredPart(
    '48457',
    'Bar 2L with Two Clips and Bottom Stud',
    2,
    1,
    7,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 0 },
  ),
  contouredPart('4873', 'Bar 1 x 6 with Studs Open', 6, 1, 3, 'brick', 'detail', {
    top: cells([
      [4, 0],
      [3, 0],
      [1, 0],
      [2, 0],
    ]),
    bottom: cells([
      [5, 0],
      [0, 0],
    ]),
  }),
  contouredPart(
    '66909',
    'Bar 2L with Top Studs',
    1,
    1,
    6,
    'brick',
    'detail',
    { top: cells([[0, 0]]), bottom: [] },
    { ldrawBaseY: 44 },
  ),
  contouredPart(
    '68211',
    'Bar 1 L with Three Prongs',
    1,
    1,
    4,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: -1.89, z: -0.07 }, ldrawBaseY: 4 },
  ),
  contouredPart(
    '7078',
    'Bar 6L with Stop Rings Double Bent',
    1,
    2,
    15,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 5 }, ldrawBaseY: 16 },
  ),
  contouredPart(
    '6016',
    'Bar 1 x 4 x 3 Window',
    4,
    1,
    8,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 30 },
  ),
  contouredPart(
    '6046',
    'Bar 9 x 13',
    13,
    9,
    1,
    'plate',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 4 },
  ),
  contouredPart(
    '7768',
    'Bar 1L with 0.8 Dome',
    1,
    1,
    4,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 0 },
  ),
  contouredPart(
    '84868',
    'Bar 2L T-shaped with Two Bar Holes and Bottom Tube',
    2,
    1,
    6,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 0 },
  ),
  contouredPart(
    '88695',
    'Bar 0.5L with Faceted Spike 1L',
    1,
    1,
    4,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawCenter: { x: 0, z: 2.4 }, ldrawBaseY: 10 },
  ),
  contouredPart(
    '89519',
    'Bar Grille 9 x 13 with Studs and Tips',
    9,
    13,
    2,
    'plate',
    'detail',
    {
      top: cells([
        [1, 11],
        [3, 11],
        [5, 11],
        [7, 11],
        [1, 9],
        [3, 9],
        [5, 9],
        [7, 9],
        [1, 7],
        [3, 7],
        [5, 7],
        [7, 7],
        [1, 5],
        [3, 5],
        [5, 5],
        [7, 5],
        [1, 3],
        [3, 3],
        [5, 3],
        [7, 3],
        [1, 1],
        [3, 1],
        [5, 1],
        [7, 1],
      ]),
      bottom: cells([
        [1, 11],
        [3, 11],
        [5, 11],
        [7, 11],
        [1, 9],
        [3, 9],
        [5, 9],
        [7, 9],
        [1, 7],
        [3, 7],
        [5, 7],
        [7, 7],
        [1, 5],
        [3, 5],
        [5, 5],
        [7, 5],
        [1, 3],
        [3, 3],
        [5, 3],
        [7, 3],
        [1, 1],
        [3, 1],
        [5, 1],
        [7, 1],
      ]),
    },
    { ldrawBaseY: 8 },
  ),
  contouredPart(
    '92690',
    'Bar 1L with Top Stud and Two Side Studs',
    1,
    1,
    5,
    'brick',
    'detail',
    { top: cells([[0, 0]]), bottom: [] },
    { ldrawBaseY: 34 },
  ),
  contouredPart(
    '95229',
    'Bar 1 x 8 x 4 Gate with Curved Top',
    8,
    1,
    9,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 34 },
  ),
  contouredPart(
    '6076',
    'Bar 12L with Hollow Studs, Towball and Slit',
    1,
    12,
    3,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawCenter: { x: 0, z: 63.85 },
      ldrawBaseY: 10,
      bars: [{ from: [0.5, 1.25, 0.01], to: [0.5, 1.25, 11.99] }],
    },
  ),
  contouredPart('6187', 'Bar 1 x 4 x 2', 4, 1, 6, 'brick', 'detail', { bottom: [] }),
  contouredPart('6140', 'Bar 1 x 6 with Studs Closed', 6, 1, 3, 'brick', 'detail', {
    top: cells([
      [4, 0],
      [3, 0],
      [1, 0],
      [2, 0],
    ]),
    bottom: cells([
      [5, 0],
      [0, 0],
    ]),
  }),
  contouredPart(
    '99784',
    'Bar 12L with Plate 1 x 2 with Hollow Studs and Hollow Stud',
    1,
    12,
    1,
    'plate',
    'detail',
    {
      top: cells([
        [0, 0],
        [0, 1],
        [0, 10],
      ]),
      bottom: [],
    },
  ),
  contouredPart(
    '99061',
    'Bar 11 x 13 Grille',
    14,
    11,
    2,
    'plate',
    'detail',
    {
      top: cells([
        [8, 5],
        [11, 5],
        [5, 5],
        [2, 5],
      ]),
      bottom: [],
    },
    { ldrawBaseY: 8 },
  ),
  contouredPart(
    'u9531a',
    'Bar 4.8L with Stop',
    1,
    1,
    12,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 0, bars: [{ from: [0.5, 0, 0.5], to: [0.5, 12, 0.5] }] },
  ),
  contouredPart(
    '63965a',
    'Bar 6L with Thick Stop',
    1,
    1,
    15,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 16, bars: [{ from: [0.5, 2, 0.5], to: [0.5, 15, 0.5] }] },
  ),
  contouredPart(
    '64727',
    'Bar 0.5L with Blade 3L',
    1,
    1,
    9,
    'brick',
    'detail',
    { bottom: [] },
    { ldrawBaseY: 10 },
  ),
  contouredPart(
    '67131',
    'Bar 2L with Top Studs',
    1,
    1,
    6,
    'brick',
    'detail',
    { top: cells([[0, 0]]), bottom: [] },
    { ldrawBaseY: 44 },
  ),
  // A tile whose handle arches a brick high over it, the bar along its length.
  contouredPart(
    '2432',
    'Tile 1 x 2 with handle',
    2,
    1,
    4,
    'brick',
    'detail',
    {
      bottom: spans([0, 1]),
    },
    { ldrawBaseY: 32, bars: [{ from: [0.2, 3.5, 0.8], to: [1.8, 3.5, 0.8] }] },
  ),
  // A plate with a handle along its front edge, half a stud out.
  contouredPart(
    '2540',
    'Plate 1 x 2 with handle on side',
    2,
    2,
    1,
    'plate',
    'detail',
    {
      top: spans(null, [0, 1]),
      bottom: spans(null, [0, 1]),
    },
    {
      ldrawCenter: { x: 0, z: -10 },
      bars: [{ from: [0.4, 0.75, 0.5], to: [1.6, 0.75, 0.5] }],
    },
  ),
  // Clip plates: each clip half a stud out from the plate's front edge, its grip level with the
  // plate, holding a bar that runs along the edge (or, on the end clip, straight out).
  contouredPart(
    '4081b',
    'Plate 1 x 1 with clip',
    1,
    2,
    1,
    'plate',
    'detail',
    {
      top: spans(null, [0, 0]),
      bottom: spans(null, [0, 0]),
    },
    { ldrawCenter: { x: 0, z: -10 }, clips: [{ at: [0.5, 0.75, 0.5], axis: 'x' }] },
  ),
  contouredPart(
    '60470a',
    'Plate 1 x 2 with 2 clips',
    2,
    2,
    1,
    'plate',
    'detail',
    {
      top: spans(null, [0, 1]),
      bottom: spans(null, [0, 1]),
    },
    {
      ldrawCenter: { x: 0, z: -10 },
      clips: [
        { at: [0.5, 0.75, 0.5], axis: 'x' },
        { at: [1.5, 0.75, 0.5], axis: 'x' },
      ],
    },
  ),
  contouredPart(
    '63868',
    'Plate 1 x 2 with clip on end',
    3,
    1,
    1,
    'plate',
    'detail',
    {
      top: spans([0, 1]),
      bottom: spans([0, 1]),
    },
    { ldrawCenter: { x: 10, z: 0 }, clips: [{ at: [2.5, 0.75, 0.5], axis: 'z' }] },
  ),
  // A flag hung by two clips up its edge on a vertical bar, the cloth reaching two studs out.
  contouredPart(
    '2335',
    'Flag 2 x 2',
    1,
    3,
    5,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawBaseY: 40,
      sheet: 'upright',
      ldrawCenter: { x: 0, z: 20 },
      clips: [
        { at: [0.5, 0.5, 0.5], axis: 'y' },
        { at: [0.5, 4.5, 0.5], axis: 'y' },
      ],
    },
  ),
  // Grounds: a one-piece lamppost with an open stud on its lantern, a spindled fence that
  // can carry more on its studs, and a leaf spray held by one stud at its stem.
  contouredPart('2039', 'Lamppost 2 x 2 x 7', 2, 2, 21, 'brick', 'detail', {
    top: [{ x: 0.5, z: 0.5 }],
    bottom: spans([0, 1], [0, 1]),
  }),
  detailPart('15332', 'Spindled fence 1 x 4 x 2 with studs', 1, 4, 6),
  sculptedPart('2423', 'Foliage: leaves 4 x 3', 3, 4, 1, 'foliage', {
    kind: 'plate',
    ldrawCenter: { x: 0, z: -30 },
    connections: {
      topStuds: [
        [1, 0],
        [0, 1],
        [2, 1],
        [0, 2],
        [2, 2],
        [1, 3],
      ].map(([x, z]) => ({ x, z })),
      bottomReceivers: [{ x: 1, z: 3 }],
    },
  }),
  // Facade detail. Half-arch bricks stand on one centred stud, like a jumper, with the arches
  // reaching half a stud out over the openings either side.
  contouredPart(
    '38583',
    'Brick 1 x 1 with half arches on opposite sides',
    2,
    1,
    3,
    'brick',
    'arch',
    {
      top: [{ x: 0.5, z: 0 }],
      bottom: [{ x: 0.5, z: 0 }],
    },
  ),
  contouredPart(
    '38585',
    'Brick 1 x 1 with half arches on adjacent sides',
    1.5,
    1.5,
    3,
    'brick',
    'arch',
    {
      top: [{ x: 0, z: 0.5 }],
      bottom: [{ x: 0, z: 0.5 }],
    },
    { ldrawCenter: { x: 5, z: -5 } },
  ),
  // Quarter arches stand on their one leg. The stud partway down the curve is not a mounting
  // site: the engine only has studs on a part's top.
  contouredPart(
    '6005',
    'Quarter arch 1 x 3 x 2, curved top',
    1,
    3,
    6,
    'brick',
    'arch',
    {
      bottom: spans([0, 0]),
    },
    { ldrawCenter: { x: 0, z: -20 } },
  ),
  contouredPart(
    '88292',
    'Quarter arch 1 x 3 x 2, ogee',
    1,
    3,
    6,
    'brick',
    'arch',
    {
      top: spans(null, [0, 0], [0, 0]),
      bottom: spans([0, 0]),
    },
    { ldrawCenter: { x: 0, z: 20 } },
  ),
  // More quarter arches: one leg at the first stud, the curve running out over the rest. Their
  // studs sit partway down the curve, so only 80543 has one on its top plane.
  contouredPart(
    '5850',
    'Quarter arch 1 x 3 x 2',
    1,
    3,
    6,
    'brick',
    'arch',
    { top: spans(null, [0, 0], [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 20 } },
  ),
  contouredPart(
    '3572',
    'Quarter arch 1 x 5 x 2',
    1,
    5,
    6,
    'brick',
    'arch',
    { top: spans(null, [0, 0], [0, 0], [0, 0], [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 40 } },
  ),
  contouredPart(
    '13965',
    'Quarter arch 1 x 3 x 3, pointed',
    1,
    3,
    9,
    'brick',
    'arch',
    { top: spans(null, [0, 0], [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 20 } },
  ),
  contouredPart(
    '80543',
    'Quarter arch 1 x 4 x 3',
    1,
    4,
    9,
    'brick',
    'arch',
    { top: spans(null, [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 30 } },
  ),
  contouredPart(
    '2339',
    'Quarter arch 1 x 5 x 4',
    1,
    5,
    12,
    'brick',
    'arch',
    { top: spans(null, null, [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 40 } },
  ),
  contouredPart(
    '14395',
    'Quarter arch 1 x 5 x 4, thin walls',
    1,
    5,
    12,
    'brick',
    'arch',
    { top: spans(null, null, [0, 0]), bottom: spans([0, 0]) },
    { ldrawCenter: { x: 0, z: 40 } },
  ),
  // Inverted quarter arches hang their curve from a leg that carries the one stud on top. The
  // foot at the far end sits at the base and is not a mounting site here.
  sculptedPart('18653', 'Inverted quarter arch 1 x 3 x 2', 1, 3, 6, 'arch', {
    kind: 'brick',
    shape: 'detail',
    ldrawRotation: 270,
    ldrawCenter: { x: 20, z: 0 },
    connections: { topStuds: spans([0, 0]), bottomReceivers: spans([0, 0]) },
  }),
  sculptedPart('78666', 'Inverted quarter arch 1 x 2 x 1', 1, 2, 3, 'arch', {
    kind: 'brick',
    shape: 'detail',
    ldrawRotation: 270,
    ldrawCenter: { x: 10, z: 0 },
    connections: { topStuds: spans([0, 0]), bottomReceivers: spans([0, 0]) },
  }),
  sculptedPart('30099', 'Inverted quarter arch 1 x 5 x 4', 1, 5, 12, 'arch', {
    kind: 'brick',
    shape: 'detail',
    ldrawRotation: 270,
    ldrawCenter: { x: 40, z: 0 },
    connections: { topStuds: spans([0, 0]), bottomReceivers: spans([0, 0]) },
  }),
  contouredPart(
    '43888',
    'Round column 1 x 1 x 6',
    1,
    1,
    18,
    'brick',
    'round',
    {
      top: spans([0, 0]),
      bottom: spans([0, 0]),
    },
    { shape: 'round' },
  ),
  contouredPart('4865b', 'Panel 1 x 2 x 1', 2, 1, 3, 'brick', 'detail', {
    bottom: spans([0, 1]),
  }),
  contouredPart('30413', 'Panel 1 x 4 x 1', 4, 1, 3, 'brick', 'detail', {
    bottom: spans([0, 3]),
  }),
  // Wedge plates for angled walls and octagonal towers: studs on the full-width side only.
  contouredPart('41769a', 'Wedge plate 2 x 4, right', 2, 4, 1, 'plate', 'detail', {
    top: spans([1, 1], [1, 1], [1, 1], [1, 1]),
    bottom: spans([1, 1], [1, 1], [1, 1], [0, 1]),
  }),
  contouredPart('41770a', 'Wedge plate 2 x 4, left', 2, 4, 1, 'plate', 'detail', {
    top: spans([0, 0], [0, 0], [0, 0], [0, 0]),
    bottom: spans([0, 0], [0, 0], [0, 0], [0, 1]),
  }),
  contouredPart('43722a', 'Wedge plate 2 x 3, right', 2, 3, 1, 'plate', 'detail', {
    top: spans([1, 1], [1, 1], [1, 1]),
    bottom: spans([1, 1], [1, 1], [0, 1]),
  }),
  contouredPart('43723a', 'Wedge plate 2 x 3, left', 2, 3, 1, 'plate', 'detail', {
    top: spans([0, 0], [0, 0], [0, 0]),
    bottom: spans([0, 0], [0, 0], [0, 1]),
  }),
  // Spires and onion domes: a dome-topped round brick with a hollow stud for a finial, inverted
  // dishes that flare out under a lantern (the 3 x 3 sits on one centred stud, the 4 x 4 on the
  // middle 2 x 2), and a cone with a groove round its stud for gilded tips.
  contouredPart(
    '30367c',
    'Round brick 2 x 2 with dome top',
    2,
    2,
    3,
    'brick',
    'round',
    {
      top: [{ x: 0.5, z: 0.5 }],
      bottom: spans([0, 1], [0, 1]),
    },
    { shape: 'round' },
  ),
  contouredPart(
    '43898',
    'Inverted dish 3 x 3',
    3,
    3,
    2,
    'brick',
    'round',
    {
      top: spans(null, [1, 1]),
      bottom: spans(null, [1, 1]),
    },
    { shape: 'round' },
  ),
  contouredPart(
    '3960',
    'Inverted dish 4 x 4',
    4,
    4,
    2,
    'brick',
    'round',
    {
      top: [{ x: 1.5, z: 1.5 }],
      bottom: spans(null, [1, 2], [1, 2]),
    },
    { shape: 'round' },
  ),
  architecturalPart('59900', 'Cone 1 x 1 with top groove', 1, 1, 3, 'cone', {
    connections: coneConnections(1, 1),
  }),
  // Studs out of more than one side. The reserved half stud round the body takes the side studs,
  // which stand 14 LDU up on its faces, so nothing butts up against them.
  sculptedPart('4733', 'Brick 1 x 1 with studs on four sides', 2, 2, 3, 'detail', {
    connections: { topStuds: [{ x: 0.5, z: 0.5 }], bottomReceivers: [{ x: 0.5, z: 0.5 }] },
    sideStuds: [
      { x: 1, y: 1.75, z: 0.5, facing: '-z' },
      { x: 0.5, y: 1.75, z: 1, facing: '-x' },
      { x: 1, y: 1.75, z: 1.5, facing: '+z' },
      { x: 1.5, y: 1.75, z: 1, facing: '+x' },
    ],
  }),
  sculptedPart('47905', 'Brick 1 x 1 with studs on two opposite sides', 1, 2, 3, 'detail', {
    connections: { topStuds: [{ x: 0, z: 0.5 }], bottomReceivers: [{ x: 0, z: 0.5 }] },
    sideStuds: [
      { x: 0.5, y: 1.75, z: 0.5, facing: '-z' },
      { x: 0.5, y: 1.75, z: 1.5, facing: '+z' },
    ],
  }),
  // A 1 x 2 plate with a 1 x 2 plate standing up off its front edge, studs out, for signs and
  // trim. Its envelope reaches up to the top of the standing plate, so the lying plate's own
  // studs are covered: it takes pieces only on the two studs out front.
  sculptedPart('99780', 'Bracket 1 x 2 - 1 x 2 up', 2, 1.5, 2.5, 'detail', {
    kind: 'plate',
    ldrawCenter: { x: 0, z: -5 },
    ldrawBaseY: 8,
    connections: {
      topStuds: [],
      bottomReceivers: [
        { x: 0, z: 0.5 },
        { x: 1, z: 0.5 },
      ],
    },
    sideStuds: [
      { x: 0.5, y: 1.25, z: 0.3, facing: '-z' },
      { x: 1.5, y: 1.25, z: 0.3, facing: '-z' },
    ],
  }),
  // A hinge brick in two halves: the base is a 1 x 2 brick with a cradle on top, the top a
  // 1 x 2 plate whose knuckle drops into the cradle. Together they stand a brick tall, and the
  // top turns about the pair's long axis, 10 LDU under its studs, to tilt what it carries.
  sculptedPart('3937', 'Hinge brick 1 x 2 base', 2, 1, 3, 'detail', {
    connections: { topStuds: [], bottomReceivers: spans([0, 1]) },
    hinge: { role: 'base', pivot: [1, 1.75, 0.5], axis: 'x' },
  }),
  sculptedPart('3938', 'Hinge brick 1 x 2 top', 2, 1, 2, 'detail', {
    kind: 'plate',
    connections: { topStuds: spans([0, 1]), bottomReceivers: [] },
    hinge: { role: 'top', pivot: [1, 0.75, 0.5], axis: 'x' },
  }),
  // A 2 x 2 brick cut along one diagonal for octagonal towers: studs on the two whole corners.
  contouredPart('87620', 'Facet brick 2 x 2', 2, 2, 3, 'brick', 'detail', {
    top: spans([0, 0], [1, 1]),
    bottom: spans([0, 0], [1, 1]),
  }),
  // A boat's sail, a sheet lying flat with its straight luff along z and the peak at high z,
  // the clew out towards +x. Mounted on its side (`facing` ±z or ±x) it stands up with the peak
  // at the top. The holes at the tack and head lie half a stud outside the box, on the luff's
  // line, so they grip a bar beside it, such as an antenna topping a mast, while the rest of the
  // mast stands clear of the sheet. The sheet lies in the middle of the box's one-plate
  // thickness, and its hemmed luff reaches past the box towards the mast, as cloth wraps one.
  contouredPart(
    'u66',
    'Sail 6 x 12 Triangular',
    5,
    13,
    1,
    'brick',
    'detail',
    { bottom: [] },
    {
      sheet: 'flat',
      ldrawCenter: { x: 60, z: 100 },
      ldrawBaseY: 4,
      clips: [
        { at: [-0.5, 0.5, 1.5], axis: 'z' },
        { at: [-0.5, 0.5, 11.4], axis: 'z' },
      ],
    },
  ),
  // A pennant or a boat's sail: the 2 x 2 flag's two clips, with the cloth tapering away.
  contouredPart(
    '44676a',
    'Flag 2 x 2 trapezoid',
    1,
    3,
    5,
    'brick',
    'detail',
    { bottom: [] },
    {
      ldrawBaseY: 40,
      sheet: 'upright',
      ldrawCenter: { x: 0, z: 20 },
      clips: [
        { at: [0.5, 0.5, 0.5], axis: 'y' },
        { at: [0.5, 4.5, 0.5], axis: 'y' },
      ],
    },
  ),
  // Wheels: a 2 x 2 plate whose two pins (bars here) reach a stud and a half out either side,
  // and a small wheel with its tyre that clips onto a pin by its hub. Pin and wheel share space,
  // so the wheel stands in the plate's outer columns, its tyre one LDU off the ground.
  contouredPart(
    '4600',
    'Plate 2 x 2 with wheel pins',
    4,
    2,
    1,
    'plate',
    'detail',
    { top: spans([1, 2], [1, 2]), bottom: spans([1, 2], [1, 2]) },
    {
      bars: [
        { from: [0.3, 0.375, 1], to: [0.9, 0.375, 1] },
        { from: [3.1, 0.375, 1], to: [3.7, 0.375, 1] },
      ],
    },
  ),
  sculptedPart('4624c01', 'Wheel 6.4 x 8 with tyre', 1, 2, 5, 'detail', {
    rests: true,
    ldrawRotation: 90,
    ldrawBaseY: 19,
    clips: [{ at: [0.5, 2.375, 1], axis: 'x' }],
  }),
  // Train track: a straight 9V section, 8 studs wide and 16 long, three plates tall with its rails
  // and sleepers, standing on the ground the way a wheel does. Its end tabs reach half a stud past
  // the box, into the recess of the next section.
  sculptedPart('74746', 'Train track straight 8 x 16', 8, 16, 3, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: STRAIGHT_ENDS,
    ldrawRotation: 90,
    ldrawBaseY: 8,
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // A single-axle train bogie with its wheelset, 6 studs across the rails and 3 along them, eight
  // plates from the tread of its wheels to the top. It stands on the rails like a wheel stands on the
  // road, and carries a car on the studs of its top, which stand in for a bogie plate clipped on. The
  // wheel flanges hang a plate lower than the treads, beside the rails, so the model's base is the tread
  // (55 LDU), not the flange's foot (63).
  sculptedPart('2878c01', 'Train bogie, single axle', 6, 3, 8, 'detail', {
    rests: true,
    ldrawBaseY: 55,
    connections: { topStuds: spans([0, 5], [0, 5], [0, 5]), bottomReceivers: [] },
  }),
  // A 9V curved section: 22.5 degrees of a wide bend, the same rails and sleepers as the straight.
  // Placed only at the four quarter turns, its box is the curve's own bounds (the bend bulges 6 studs
  // towards -z at rotation 0, hence the offset centre), so it ends a line or makes a lone bend.
  sculptedPart('74747', 'Train track curved 9 x 18', 9, 18, 3, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: CURVE_ENDS,
    bodies: CURVE_BODIES,
    ldrawRotation: 90,
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: -7 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // 9V switches: a straight route two sections long (36 studs with the tabs) and a branch that curves
  // off 22.5 degrees to the right or left, the tongue set for the straight or for the branch. The box
  // reaches the branch's end, so most of it is empty ground that nothing else can use.
  sculptedPart('75541-f1', 'Train track 9V switch, right, set straight', 21, 36, 5, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: switchEnds(-1),
    bodies: switchBodies(-1),
    ldrawRotation: 90,
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: -130 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  sculptedPart('75541-f2', 'Train track 9V switch, right, set branching', 21, 36, 5, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: switchEnds(-1),
    bodies: switchBodies(-1),
    ldrawRotation: 90,
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: -130 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  sculptedPart('75542-f1', 'Train track 9V switch, left, set straight', 21, 36, 5, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: switchEnds(1),
    bodies: switchBodies(1),
    ldrawRotation: 90,
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: 130 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  sculptedPart('75542-f2', 'Train track 9V switch, left, set branching', 21, 36, 5, 'detail', {
    rests: true,
    yawable: true,
    trackEnds: switchEnds(1),
    bodies: switchBodies(1),
    ldrawRotation: 90,
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: 130 },
    connections: { topStuds: [], bottomReceivers: [] },
  }),
  // Minifigures, stacked like the real thing: hips and legs on two studs, the torso (with arms
  // and yellow hands) on the hips, the head on the neck and hair or a hat on the head's stud.
  // Each faces -z at rotation 0. Hips and neck rise into the piece above, and hair falls round
  // the head below its own base, as clips dip under their plates.
  sculptedPart('3815c01', 'Minifigure hips and legs', 2, 2, 5, 'detail', {
    ldrawCenter: { x: 0, z: -10 },
    ldrawBaseY: 40,
    connections: { topStuds: spans(null, [0, 1]), bottomReceivers: spans(null, [0, 1]) },
  }),
  sculptedPart('76382p00', 'Minifigure torso with arms and hands', 4, 2, 4, 'detail', {
    ldrawCenter: { x: 0, z: -10 },
    ldrawBaseY: 32,
    connections: { topStuds: [{ x: 1.5, z: 1 }], bottomReceivers: spans(null, [1, 2]) },
  }),
  sculptedPart('3626bp01', 'Minifigure head with grin', 2, 2, 3, 'detail', {
    connections: { topStuds: [{ x: 0.5, z: 0.5 }], bottomReceivers: [{ x: 0.5, z: 0.5 }] },
  }),
  ...(
    [
      ['3901', 'Minifigure hair, short'],
      ['21268', 'Minifigure hair, swept back'],
      ['29633', 'Minifigure hair, bob'],
      ['3624', 'Minifigure police hat'],
    ] as const
  ).map(([id, name]) =>
    sculptedPart(id, name, 2, 2, 2, 'detail', {
      ldrawBaseY: 0,
      connections: { topStuds: [], bottomReceivers: [{ x: 0.5, z: 0.5 }] },
    }),
  ),
  sculptedPart('13565', 'Minifigure fedora', 3, 3, 2, 'detail', {
    ldrawBaseY: 0,
    connections: { topStuds: [], bottomReceivers: [{ x: 1, z: 1 }] },
  }),
  // A horse, two studs wide and ten long, facing -z, standing on its hooves the way a wheel
  // stands on the road. Its box reaches the top of its back, 7 plates up, where two studs wait for
  // a saddle; the neck and head rise past the box.
  sculptedPart('4493c01', 'Horse', 2, 10, 7, 'detail', {
    rests: true,
    ldrawBaseY: 57,
    ldrawCenter: { x: 0, z: -5 },
    connections: { topStuds: spans(null, null, null, null, null, [0, 1]), bottomReceivers: [] },
  }),
  // The saddle sits on the studs of the horse's back, its seat one plate thick, and holds a rider's
  // feet on two studs of its own, a row ahead of the ones it sits on so the legs clear the cantle
  // behind them, with a flap either side. It is four studs wide, a stud either side of the horse.
  sculptedPart('4491b', 'Horse saddle', 4, 2, 1, 'detail', {
    ldrawBaseY: 8,
    ldrawCenter: { x: 0, z: 4 },
    connections: { topStuds: spans([1, 2]), bottomReceivers: spans(null, [1, 2]) },
  }),
  // Braided string pulled straight between its end studs, which are round one-plate plugs with
  // a stud on top and a hollow below, so either end can sit on a stud or carry a piece. The cord
  // runs along x between them, just under their tops.
  ...(
    [
      ['75924', 'String braided 21L with end studs', 21],
      ['71149', 'String braided 41L with end studs', 41],
    ] as const
  ).map(([id, name, length]) =>
    sculptedPart(id, name, length, 1, 1, 'detail', {
      kind: 'plate',
      flexible: true,
      connections: {
        topStuds: [
          { x: 0, z: 0 },
          { x: length - 1, z: 0 },
        ],
        bottomReceivers: [
          { x: 0, z: 0 },
          { x: length - 1, z: 0 },
        ],
      },
    }),
  ),
];

/** The hand-made catalogue, then the parts measured from LDraw meshes (see measured-parts.ts). */
export const PARTS: readonly Part[] = [...HAND_PARTS, ...MEASURED_PARTS];
