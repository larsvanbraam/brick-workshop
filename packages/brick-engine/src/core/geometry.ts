/** Turned, tilted and strung pieces in world space: matrices, bodies and bounds. */
import type { Brick, StrungEnd } from './assembly.ts';
import { dot, radians } from './math.ts';
import { FACINGS } from './part-types.ts';
import type { Part, Rotation, Tilt } from './part-types.ts';
import { footprint, getPart } from './parts.ts';

type Matrix = readonly [number, number, number, number, number, number, number, number, number];

export type Point = readonly [number, number, number];

/** LDraw's turn about the vertical, row-major, as in a type 1 line. */
/** Cosine and sine of an angle, exact at the quarter turns and rounded to 1e-9 elsewhere. */
function trig(degrees: number): [cosine: number, sine: number] {
  const clean = (value: number) => Math.round(value * 1e9) / 1e9 + 0;
  return [clean(Math.cos((degrees * Math.PI) / 180)), clean(Math.sin((degrees * Math.PI) / 180))];
}

function turnY(degrees: number): Matrix {
  const [cosine, sine] = trig(degrees);
  return [cosine, 0, sine, 0, 1, 0, -sine + 0, 0, cosine];
}

/** Tips a part forward so its studs (LDraw -y) point to -z and its depth (+z) stands up. */
const TIP: Matrix = [1, 0, 0, 0, 0, -1, 0, 1, 0];

function multiply(first: Matrix, second: Matrix): Matrix {
  return Array.from({ length: 9 }, (_, index) => {
    const row = Math.floor(index / 3);
    const column = index % 3;
    return [0, 1, 2].reduce(
      (sum, step) => sum + first[row * 3 + step] * second[step * 3 + column],
      0,
    );
  }) as unknown as Matrix;
}

function apply(matrix: Matrix, [x, y, z]: Point): Point {
  return [
    matrix[0] * x + matrix[1] * y + matrix[2] * z,
    matrix[3] * x + matrix[4] * y + matrix[5] * z,
    matrix[6] * x + matrix[7] * y + matrix[8] * z,
  ];
}

// ---------------------------------------------------------------------------------------------
// Tilted frames. Worked in "level" LDU: x and z as in LDraw, y up (LDraw's -y).

/** Whether a part fills less than its box, so its turned bodies, not its cells, decide collisions. */
export const hasBodies = (brick: Brick) => !!getPart(brick.partId).bodies;

/** Pieces with equal keys share a tilted frame. */
export const tiltKey = (tilt: Tilt) => `${tilt.toward}:${tilt.angle}:${tilt.y}:${tilt.at}`;

/** Whether two pieces stand in the same frame: both untilted, or tilted alike. */
export function sameFrame(first: Brick, second: Brick): boolean {
  if (first.yaw || second.yaw || hasBodies(first) || hasBodies(second)) return false;
  if (!first.tilt || !second.tilt) return !first.tilt && !second.tilt;
  return tiltKey(first.tilt) === tiltKey(second.tilt);
}

/**
 * The tilt's turn, row-major, with x and z along the grid and y up: straight up ends up leaning
 * toward the tilt's side.
 */
export function getTiltTurn(tilt: Tilt): Matrix {
  return tiltTurn(tilt);
}

function tiltTurn({ toward, angle }: Tilt): Matrix {
  const radians = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(radians), Math.sin(radians)];
  if (toward === '+z') return [1, 0, 0, 0, c, -s, 0, s, c];
  if (toward === '-z') return [1, 0, 0, 0, c, s, 0, -s, c];
  if (toward === '+x') return [c, s, 0, -s, c, 0, 0, 0, 1];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** A point on the tilt's hinge line, in level LDU. */
export function tiltPivot({ toward, y, at }: Tilt): Point {
  return toward.endsWith('z') ? [0, y * 8, at * 20] : [at * 20, y * 8, 0];
}

/** Turns a point in level LDU about the tilt's hinge line. */
export function tiltPoint(tilt: Tilt, point: Point): Point {
  const pivot = tiltPivot(tilt);
  const [x, y, z] = apply(tiltTurn(tilt), [
    point[0] - pivot[0],
    point[1] - pivot[1],
    point[2] - pivot[2],
  ]);
  return [x + pivot[0], y + pivot[1], z + pivot[2]];
}

/** A strung part's end studs' bases, the tops of its plugs, in level LDU. */
export function strungEnds(brick: Brick): [Point, Point] {
  const height = getPart(brick.partId).height;
  const end = (cell: StrungEnd): Point => [
    (cell.x + 0.5) * 20,
    (cell.y + height) * 8,
    (cell.z + 0.5) * 20,
  ];
  return [end(brick), end(brick.strung!)];
}

/**
 * What a strung part fills: its two plugs, standing upright like 1 x 1 round plates, and the cord
 * between them as a thin turned box. The box starts where the cord leaves each plug's own cell.
 */
export function strungBodies(brick: Brick): (Brick | Box)[] {
  if (!brick.strung) return [brick];
  const plug = (cell: StrungEnd): Brick => ({
    id: brick.id,
    partId: '6141',
    color: brick.color,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    rotation: 0,
  });
  // The cord runs 1.5 LDU under the plugs' tops.
  const [a, b] = strungEnds(brick).map(([x, y, z]): Point => [x, y - 1.5, z]);
  const offset: Point = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(...offset);
  const along: Point = [offset[0] / length, offset[1] / length, offset[2] / length];
  const flat = Math.hypot(along[0], along[2]);
  const across: Point = [-along[2] / flat, 0, along[0] / flat];
  // How far along the cord it crosses the edge of a plug's 1 x 1 cell.
  const leaves = 10 / Math.max(Math.abs(along[0]), Math.abs(along[2]));
  const cord: Box = {
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    axes: [along, cross(across, along), across],
    half: [Math.max(0, length / 2 - leaves), 2, 2],
  };
  return [plug(brick), plug(brick.strung), cord];
}

/** A piece's body as an oriented box in level LDU: centre, unit axes and half extents. */
interface Box {
  center: Point;
  axes: readonly [Point, Point, Point];
  half: Point;
}

/** A part's solid bodies as turned boxes in the world; a part without any fills its whole box. */
export function bodyBoxes(brick: Brick): Box[] {
  const bodies = getPart(brick.partId).bodies;
  if (!bodies || brick.tilt || brick.facing) return [bodyBox(brick)];
  const { x, z, matrix } = getLDrawTransform(brick);
  const height = footprint(brick).height;
  return bodies.map((body) => {
    const lead = radians(body.angle);
    const [lx, lz] = [Math.cos(lead), Math.sin(lead)];
    // The matrix turns the part's x and z; a vector (a, b) lands on (m0 a + m2 b, m6 a + m8 b).
    const turn = (a: number, b: number): Point => [
      matrix[0] * a + matrix[2] * b,
      0,
      matrix[6] * a + matrix[8] * b,
    ];
    return {
      center: [
        x + matrix[0] * body.x + matrix[2] * body.z,
        (brick.y + height / 2) * 8,
        z + matrix[6] * body.x + matrix[8] * body.z,
      ],
      half: [body.length / 2, height * 4, body.width / 2],
      axes: [turn(lx, lz), [0, 1, 0], turn(-lz, lx)],
    };
  });
}

export function bodyBox(brick: Brick): Box {
  const size = footprint(brick);
  const center: Point = [
    (brick.x + size.width / 2) * 20,
    (brick.y + size.height / 2) * 8,
    (brick.z + size.depth / 2) * 20,
  ];
  const half: Point = [size.width * 10, size.height * 4, size.depth * 10];
  if (!brick.tilt) {
    // A yawed piece's cells turn about their middle: its x axis lands on (cos, -sin), as the
    // LDraw turn does.
    const [cosine, sine] = trig(brick.yaw ?? 0);
    return {
      center,
      half,
      axes: [
        [cosine, 0, -sine],
        [0, 1, 0],
        [sine, 0, cosine],
      ],
    };
  }
  const turn = tiltTurn(brick.tilt);
  const column = (index: number): Point => [turn[index], turn[index + 3], turn[index + 6]];
  return { center: tiltPoint(brick.tilt, center), half, axes: [column(0), column(1), column(2)] };
}

/**
 * The level box a piece fills in the world: studs across, plates up. A tilted piece's box holds
 * its whole turned body.
 */
export function getWorldBounds(brick: Brick) {
  if (brick.strung) {
    const ends = [brick, brick.strung];
    const height = getPart(brick.partId).height;
    return {
      minX: Math.min(...ends.map((end) => end.x)),
      maxX: Math.max(...ends.map((end) => end.x)) + 1,
      minY: Math.min(...ends.map((end) => end.y)),
      maxY: Math.max(...ends.map((end) => end.y)) + height,
      minZ: Math.min(...ends.map((end) => end.z)),
      maxZ: Math.max(...ends.map((end) => end.z)) + 1,
    };
  }
  if (!brick.tilt && getPart(brick.partId).bodies) {
    // A part with bodies fills only them, so its bounds are the boxes round its bodies.
    const boxes = bodyBoxes(brick);
    const reach = (box: Box, axis: number) =>
      box.axes.reduce(
        (sum, direction, index) => sum + Math.abs(direction[axis]) * box.half[index],
        0,
      );
    return {
      minX: Math.min(...boxes.map((box) => box.center[0] - reach(box, 0))) / 20,
      maxX: Math.max(...boxes.map((box) => box.center[0] + reach(box, 0))) / 20,
      minY: brick.y,
      maxY: brick.y + footprint(brick).height,
      minZ: Math.min(...boxes.map((box) => box.center[2] - reach(box, 2))) / 20,
      maxZ: Math.max(...boxes.map((box) => box.center[2] + reach(box, 2))) / 20,
    };
  }
  if (!brick.tilt && !brick.yaw) {
    const size = footprint(brick);
    return {
      minX: brick.x,
      maxX: brick.x + size.width,
      minY: brick.y,
      maxY: brick.y + size.height,
      minZ: brick.z,
      maxZ: brick.z + size.depth,
    };
  }
  const { center, axes, half } = bodyBox(brick);
  const reach = [0, 1, 2].map((axis) =>
    axes.reduce((sum, direction, index) => sum + Math.abs(direction[axis]) * half[index], 0),
  );
  return {
    minX: (center[0] - reach[0]) / 20,
    maxX: (center[0] + reach[0]) / 20,
    minY: (center[1] - reach[1]) / 8,
    maxY: (center[1] + reach[1]) / 8,
    minZ: (center[2] - reach[2]) / 20,
    maxZ: (center[2] + reach[2]) / 20,
  };
}

const cross = (first: Point, second: Point): Point => [
  first[1] * second[2] - first[2] * second[1],
  first[2] * second[0] - first[0] * second[2],
  first[0] * second[1] - first[1] * second[0],
];

/**
 * How far, in LDU, pieces in different frames may press into each other: a tilted panel's
 * edge rounds over its neighbours where real plates flex or leave a sliver of air.
 */
const TILT_SLACK = 2;

/** Whether two oriented boxes overlap by more than the slack, by separating axes. */
export function boxesOverlap(first: Box, second: Box): boolean {
  const offset: Point = [
    second.center[0] - first.center[0],
    second.center[1] - first.center[1],
    second.center[2] - first.center[2],
  ];
  const candidates: Point[] = [...first.axes, ...second.axes];
  for (const a of first.axes) for (const b of second.axes) candidates.push(cross(a, b));
  for (const candidate of candidates) {
    const size = Math.hypot(...candidate);
    if (size < 1e-6) continue;
    const axis: Point = [candidate[0] / size, candidate[1] / size, candidate[2] / size];
    const reach = (box: Box) =>
      box.axes.reduce(
        (sum, direction, index) => sum + Math.abs(dot(direction, axis)) * box.half[index],
        0,
      );
    if (Math.abs(dot(offset, axis)) >= reach(first) + reach(second) - TILT_SLACK) return false;
  }
  return true;
}

/**
 * Where a mounted piece puts each point of the upright part, in LDraw units: the part's box,
 * spun by its rotation, tipped over and turned to its facing, lands centred on its footprint.
 */
export function mounting(brick: Brick, part: Part) {
  const size = footprint(brick);
  const turn = multiply(
    multiply(turnY(FACINGS.indexOf(brick.facing!) * 90), TIP),
    turnY(brick.rotation),
  );
  const from: Point = [part.width * 10, -part.height * 4, part.depth * 10];
  const to: Point = [
    (brick.x + size.width / 2) * 20,
    -(brick.y + size.height / 2) * 8,
    (brick.z + size.depth / 2) * 20,
  ];
  return {
    turn,
    place: (point: Point): Point => {
      const [x, y, z] = apply(turn, [point[0] - from[0], point[1] - from[1], point[2] - from[2]]);
      return [x + to[0], y + to[1], z + to[2]];
    },
  };
}

/**
 * Where a part's LDraw origin goes and how it is turned. `rotation` is the turn about the
 * vertical for upright pieces; `matrix` is the full row-major turn, which mounted pieces need.
 */
export function getLDrawTransform(brick: Brick): {
  x: number;
  y: number;
  z: number;
  rotation: Rotation;
  matrix: Matrix;
} {
  const part = getPart(brick.partId);
  if (brick.strung) {
    // The part's own x runs from one end stud to the other; leaning it that way keeps the plugs
    // upright, so the cord runs straight between end studs at different heights.
    const [a, b] = strungEnds(brick).map(([x, y, z]): Point => [x, -y, z]);
    const span = (part.width - 1) * 20;
    const along: Point = [(b[0] - a[0]) / span, (b[1] - a[1]) / span, (b[2] - a[2]) / span];
    const flat = Math.hypot(along[0], along[2]);
    const round = (value: number) => Math.round(value * 10000) / 10000 + 0;
    return {
      x: round((a[0] + b[0]) / 2),
      y: round((a[1] + b[1]) / 2),
      z: round((a[2] + b[2]) / 2),
      rotation: 0,
      matrix: [along[0], 0, -along[2] / flat, along[1], 1, 0, along[2], 0, along[0] / flat].map(
        round,
      ) as unknown as Matrix,
    };
  }
  if (brick.tilt) {
    // Placed upright, then turned about the hinge line; LDraw's y points down.
    const { tilt, ...rest } = brick;
    const upright = getLDrawTransform(rest);
    const flip: Matrix = [1, 0, 0, 0, -1, 0, 0, 0, 1];
    const turn = multiply(multiply(flip, tiltTurn(tilt)), flip);
    const round = (value: number) => Math.round(value * 10000) / 10000 + 0;
    const [x, y, z] = tiltPoint(tilt, [upright.x, -upright.y, upright.z]);
    return {
      x: round(x),
      y: round(-y),
      z: round(z),
      rotation: upright.rotation,
      matrix: multiply(turn, upright.matrix).map(round) as unknown as Matrix,
    };
  }
  if (brick.facing) {
    const upright = getLDrawTransform({
      ...brick,
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      facing: undefined,
    });
    const { turn, place } = mounting(brick, part);
    const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
    const [x, y, z] = place([upright.x, upright.y, upright.z]).map(round);
    return {
      x,
      y,
      z,
      rotation: upright.rotation,
      matrix: multiply(turn, upright.matrix).map(round) as unknown as Matrix,
    };
  }
  const size = footprint(brick);
  if (brick.upsideDown) {
    // Turned as usual, then half round about the part's width through the middle of its cells.
    const turned = getLDrawTransform({ ...brick, upsideDown: undefined });
    const flip = brick.rotation % 180 === 0 ? [1, -1, -1] : [-1, -1, 1];
    const center = [
      (brick.x + size.width / 2) * 20,
      -(brick.y + size.height / 2) * 8,
      (brick.z + size.depth / 2) * 20,
    ];
    const [x, y, z] = [turned.x, turned.y, turned.z].map(
      (value, axis) => center[axis] + flip[axis] * (value - center[axis]) + 0,
    );
    return {
      x,
      y,
      z,
      rotation: turned.rotation,
      matrix: turned.matrix.map(
        (value, index) => flip[Math.floor(index / 3)] * value + 0,
      ) as unknown as Matrix,
    };
  }
  const rotation = ((brick.rotation + part.ldrawRotation) % 360) as Rotation;
  const turn = rotation + (brick.yaw ?? 0);
  const [cosine, sine] = trig(turn);
  const center = part.ldrawCenter ?? { x: 0, z: 0 };
  const round = (value: number) => (brick.yaw ? Math.round(value * 1e4) / 1e4 + 0 : value);
  return {
    x: round((brick.x + size.width / 2) * 20 - cosine * center.x - sine * center.z),
    y: -brick.y * 8 - (part.ldrawBaseY ?? size.height * 8),
    z: round((brick.z + size.depth / 2) * 20 + sine * center.x - cosine * center.z),
    rotation,
    matrix: turnY(turn),
  };
}
