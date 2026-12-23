import { COLORS, PLATE_HEIGHT, getPart, getWorldBounds } from '@brick-workshop/engine';
import type { Brick, Part } from '@brick-workshop/engine';
import { chunkKey } from '../chunks.ts';
import { FarMesh, SEAMLESS, STUDDED, colorHex, rgb } from './far-mesh.ts';
import type { FarChunk, Point } from './far-mesh.ts';

/** Sides and undersides darken a little, so a step reads against the top it stands on. */
const SIDE_SHADE = 0.78;
const UNDER_SHADE = 0.6;
/** Clear glass from outside: the room behind it, not the white of the colour. */
const GLASS = 0x4c5a68;
/** A slope's low edge stands this many plates tall before the slope starts, as on the real part. */
const LIP = 1;
/** Track: how much of its height is bed, and how far out its rails lie, how wide and how dark. */
const BED = 0.35;
const RAIL = { out: 2.5, half: 0.3, shade: 0.45 } as const;
/** Families that fill their cells, so a face against one is out of sight. */
const HOLLOW = new Set<Part['family']>(['foliage', 'detail', 'door', 'window', 'cone', 'round']);

const colorById = new Map(COLORS.map((color) => [color.id, color]));

/** A piece's colour as the far look draws it: glass dark, as it looks from outside. */
function hexFor(id: number) {
  const color = colorById.get(id);
  if (color && color.alpha < 255 && color.luminance > 0.6) return GLASS;
  return colorHex(id);
}

/** Whether a piece fills its cells whole: an upright box on the grid, opaque and not a slope. */
function fills(brick: Brick, part: Part) {
  if (brick.tilt || brick.yaw || brick.facing || brick.strung || part.bodies) return false;
  if (part.family === 'slope' || part.shape === 'slope' || part.shape === 'inverted-slope')
    return false;
  if (HOLLOW.has(part.family) || HOLLOW.has(part.shape)) return false;
  if ((colorById.get(brick.color)?.alpha ?? 255) < 255) return false;
  return Number.isInteger(brick.x) && Number.isInteger(brick.z) && Number.isInteger(brick.y);
}

/**
 * Outlines of the round parts, turned about their middle: pairs of how far out (a share of half
 * the part's width) and how high (a share of its height), bottom to top. A tree from afar is the
 * shape of its crown, which a box round it would make a pillar of.
 */
type Profile = readonly (readonly [number, number])[];
const PROFILES: Record<string, Profile> = {
  // Pyramidal evergreen: a stub of trunk, then a cone.
  '3471': [
    [0.14, 0],
    [0.14, 0.08],
    [1, 0.14],
    [0.5, 0.6],
    [0, 1],
  ],
  // Oval tree: a stub of trunk under an egg of a crown.
  '3470': [
    [0.14, 0],
    [0.14, 0.12],
    [0.7, 0.2],
    [1, 0.45],
    [0.85, 0.75],
    [0.4, 0.95],
    [0, 1],
  ],
  // Bush: a dome.
  '6064': [
    [0.65, 0],
    [1, 0.3],
    [0.8, 0.75],
    [0, 1],
  ],
};
const CYLINDER: Profile = [
  [1, 0],
  [1, 1],
];
const CONE: Profile = [
  [1, 0],
  [0.45, 1],
];
/** Sides a turned part is drawn with: from afar eight read as round. */
const ROUND_SIDES = 8;

/** The outline a part is turned from, if it is a round one. */
function profileOf(part: Part): Profile | undefined {
  if (PROFILES[part.id]) return PROFILES[part.id];
  if (part.family === 'round' || part.shape === 'round') return CYLINDER;
  if (part.family === 'cone' || part.shape === 'cone') return CONE;
  return undefined;
}

/** The way a slope's low side points on the build grid, from its turn (unturned it is -z). */
const LOW_SIDE: Record<number, readonly [number, number]> = {
  0: [0, -1],
  90: [-1, 0],
  180: [0, 1],
  270: [1, 0],
};

/**
 * A chunk's pieces from a little further off, as one mesh: each piece a plain solid in its colour,
 * a box round it, or a wedge for a slope, with studs and seams left to the shader. Faces against a
 * piece that fills its cells are left out, which is most of the ground, so the mesh is a fraction
 * of what the pieces themselves would draw while keeping their shapes, roofs and colours.
 */
export function brickChunk(
  bricks: readonly Brick[],
  cx: number,
  cz: number,
  frame: number,
): FarChunk {
  const mesh = new FarMesh();
  const half = frame / 2;
  // Cells taken by pieces that fill them: one stud across and one plate tall.
  const solid = new Set<number>();
  const cell = (x: number, y: number, z: number) =>
    ((y + 4096) * 8192 + (x + 4096)) * 8192 + (z + 4096);
  const parts = bricks.map((brick) => getPart(brick.partId));
  bricks.forEach((brick, index) => {
    if (!fills(brick, parts[index])) return;
    const bounds = getWorldBounds(brick);
    for (let y = bounds.minY; y < bounds.maxY; y++)
      for (let x = bounds.minX; x < bounds.maxX; x++)
        for (let z = bounds.minZ; z < bounds.maxZ; z++) solid.add(cell(x, y, z));
  });
  /** Whether every cell in the box is filled. */
  const covered = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        for (let z = z0; z < z1; z++) if (!solid.has(cell(x, y, z))) return false;
    return true;
  };
  // Build-grid studs and plates to scene units: the frame is centred and z runs the other way.
  const at = (x: number, y: number, z: number): Point => [x - half, y * PLATE_HEIGHT, half - z];

  /** Straight track: a low bed with two rails on it. As one box they would be a slab. */
  const track = ({ minX, maxX, minY, maxY, minZ, maxZ }: Bounds, top: Point, side: Point) => {
    const alongX = maxX - minX > maxZ - minZ;
    const bed = minY + (maxY - minY) * BED;
    const strip = (a: number, b: number, y0: number, y1: number, tint: Point) => {
      const [x0, x1, z0, z1] = alongX ? [minX, maxX, a, b] : [a, b, minZ, maxZ];
      mesh.quad(at(x0, y1, z0), at(x1, y1, z0), at(x1, y1, z1), at(x0, y1, z1), [0, 1, 0], tint);
      for (const [edge, out] of [
        [a, -1],
        [b, 1],
      ] as const)
        if (alongX)
          mesh.quad(
            at(x0, y0, edge),
            at(x1, y0, edge),
            at(x1, y1, edge),
            at(x0, y1, edge),
            [0, 0, -out],
            side,
          );
        else
          mesh.quad(
            at(edge, y0, z0),
            at(edge, y0, z1),
            at(edge, y1, z1),
            at(edge, y1, z0),
            [out, 0, 0],
            side,
          );
    };
    const [low, high] = alongX ? [minZ, maxZ] : [minX, maxX];
    strip(low, high, minY, bed, top);
    const middle = (low + high) / 2;
    const dark: Point = [top[0] * RAIL.shade, top[1] * RAIL.shade, top[2] * RAIL.shade];
    for (const off of [-RAIL.out, RAIL.out])
      strip(middle + off - RAIL.half, middle + off + RAIL.half, bed, maxY, dark);
  };

  bricks.forEach((brick, index) => {
    const part = parts[index];
    const { minX, maxX, minY, maxY, minZ, maxZ } = getWorldBounds(brick);
    if (maxX - minX < 1e-6 || maxY - minY < 1e-6 || maxZ - minZ < 1e-6) return;
    const hex = hexFor(brick.color);
    const top = rgb(hex);
    const side = rgb(hex, SIDE_SHADE);
    const under = rgb(hex, UNDER_SHADE);
    const grid =
      Number.isInteger(minX) &&
      Number.isInteger(maxX) &&
      Number.isInteger(minZ) &&
      Number.isInteger(maxZ) &&
      Number.isInteger(minY) &&
      Number.isInteger(maxY);
    // A face of a piece on the grid is out of sight when the cells across it are all filled.
    const hidden = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
      grid && covered(x0, x1, y0, y1, z0, z1);
    if (part.trackEnds?.length === 2 && !brick.yaw && !brick.tilt && !brick.facing) {
      const [w, d] = [maxX - minX, maxZ - minZ];
      if (Math.max(w, d) === 16 && Math.min(w, d) === 8)
        return track({ minX, maxX, minY, maxY, minZ, maxZ }, top, side);
    }
    const slope =
      !brick.tilt &&
      !brick.facing &&
      !brick.yaw &&
      (part.family === 'slope' || part.shape === 'slope') &&
      LOW_SIDE[brick.rotation];

    if (!hidden(minX, maxX, minY - 1, minY, minZ, maxZ) && minY > 0)
      mesh.quad(
        at(minX, minY, minZ),
        at(maxX, minY, minZ),
        at(maxX, minY, maxZ),
        at(minX, minY, maxZ),
        [0, -1, 0],
        under,
      );

    if (slope) {
      wedge(mesh, at, { minX, maxX, minY, maxY, minZ, maxZ }, slope, top, side);
      return;
    }

    const studded = part.kind !== 'tile' && part.connections.topStuds.length > 0;
    const profile = !brick.tilt && !brick.facing && !brick.yaw && profileOf(part);
    if (profile) {
      lathe(mesh, at, { minX, maxX, minY, maxY, minZ, maxZ }, profile, top, side, studded);
      return;
    }
    if (!hidden(minX, maxX, maxY, maxY + 1, minZ, maxZ))
      mesh.quad(
        at(minX, maxY, minZ),
        at(maxX, maxY, minZ),
        at(maxX, maxY, maxZ),
        at(minX, maxY, maxZ),
        [0, 1, 0],
        top,
        studded ? STUDDED : 0,
      );
    if (!hidden(minX - 1, minX, minY, maxY, minZ, maxZ))
      mesh.quad(
        at(minX, minY, minZ),
        at(minX, minY, maxZ),
        at(minX, maxY, maxZ),
        at(minX, maxY, minZ),
        [-1, 0, 0],
        side,
      );
    if (!hidden(maxX, maxX + 1, minY, maxY, minZ, maxZ))
      mesh.quad(
        at(maxX, minY, maxZ),
        at(maxX, minY, minZ),
        at(maxX, maxY, minZ),
        at(maxX, maxY, maxZ),
        [1, 0, 0],
        side,
      );
    // Grid -z is scene +z.
    if (!hidden(minX, maxX, minY, maxY, minZ - 1, minZ))
      mesh.quad(
        at(maxX, minY, minZ),
        at(minX, minY, minZ),
        at(minX, maxY, minZ),
        at(maxX, maxY, minZ),
        [0, 0, 1],
        side,
      );
    if (!hidden(minX, maxX, minY, maxY, maxZ, maxZ + 1))
      mesh.quad(
        at(minX, minY, maxZ),
        at(maxX, minY, maxZ),
        at(maxX, maxY, maxZ),
        at(minX, maxY, maxZ),
        [0, 0, -1],
        side,
      );
  });
  return mesh.done(chunkKey(cx, cz), cx, cz, 'bricks');
}

type Bounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};

/**
 * A slope as a wedge: full height along its high side, a lip of a plate along its low side, the
 * sloped face between, and the two ends that close it.
 */
function wedge(
  mesh: FarMesh,
  at: (x: number, y: number, z: number) => Point,
  { minX, maxX, minY, maxY, minZ, maxZ }: Bounds,
  [dx, dz]: readonly [number, number],
  top: Point,
  side: Point,
) {
  const lip = Math.min(minY + LIP, maxY);
  // Corners on the grid by where they lie across the slope (0 low, 1 high) and along it (0, 1).
  const alongX = dx === 0;
  const corner = (across: 0 | 1, along: 0 | 1, y: number): Point => {
    // The low side is the -dx / -dz end when the slope falls that way.
    const low = alongX ? (dz < 0 ? minZ : maxZ) : dx < 0 ? minX : maxX;
    const high = alongX ? (dz < 0 ? maxZ : minZ) : dx < 0 ? maxX : minX;
    const a = across ? high : low;
    const b = along ? (alongX ? maxX : maxZ) : alongX ? minX : minZ;
    return alongX ? at(b, y, a) : at(a, y, b);
  };
  // Outward hints in scene units (grid z is scene -z).
  const downhill: Point = [dx, 0, -dz];
  const uphill: Point = [-dx, 0, dz];
  const up: Point = [dx * 0.7, 0.7, -dz * 0.7];
  const end0: Point = alongX ? [-1, 0, 0] : [0, 0, 1];
  const end1: Point = alongX ? [1, 0, 0] : [0, 0, -1];
  // The high side, the lip and the slope itself.
  mesh.quad(
    corner(1, 0, minY),
    corner(1, 1, minY),
    corner(1, 1, maxY),
    corner(1, 0, maxY),
    uphill,
    side,
  );
  mesh.quad(
    corner(0, 0, minY),
    corner(0, 1, minY),
    corner(0, 1, lip),
    corner(0, 0, lip),
    downhill,
    side,
    SEAMLESS,
  );
  mesh.quad(corner(0, 0, lip), corner(0, 1, lip), corner(1, 1, maxY), corner(1, 0, maxY), up, top);
  // The two ends: the high side's full height down to the lip.
  for (const [along, out] of [
    [0, end0],
    [1, end1],
  ] as const)
    mesh.quad(
      corner(0, along, minY),
      corner(1, along, minY),
      corner(1, along, maxY),
      corner(0, along, lip),
      out,
      side,
    );
}

/**
 * A round part turned from its outline with a few sides, without seams down its facets (they
 * would show as stripes), and closed with a cap where its top is flat.
 */
function lathe(
  mesh: FarMesh,
  at: (x: number, y: number, z: number) => Point,
  { minX, maxX, minY, maxY, minZ, maxZ }: Bounds,
  profile: Profile,
  top: Point,
  side: Point,
  studded: boolean,
) {
  const [mx, mz] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const [rx, rz] = [(maxX - minX) / 2, (maxZ - minZ) / 2];
  const height = maxY - minY;
  // Turned by half a side, so a square part's flats face the way its sides do.
  const ring = (r: number, t: number) =>
    Array.from({ length: ROUND_SIDES }, (_, i) => {
      const angle = ((i + 0.5) / ROUND_SIDES) * Math.PI * 2;
      return at(mx + Math.cos(angle) * rx * r, minY + t * height, mz + Math.sin(angle) * rz * r);
    });
  // Out through the middle of side i, in scene units (grid z is scene -z).
  const outward = (i: number): Point => {
    const angle = ((i + 1) / ROUND_SIDES) * Math.PI * 2;
    return [Math.cos(angle), 0, -Math.sin(angle)];
  };
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, t0] = profile[k];
    const [r1, t1] = profile[k + 1];
    const lower = ring(r0, t0);
    const upper = ring(r1, t1);
    for (let i = 0; i < ROUND_SIDES; i++) {
      const j = (i + 1) % ROUND_SIDES;
      // The wider ring's corners go first, so a ring closing to a point still gives the face
      // two corners to take its facing from.
      if (r0 >= r1) mesh.quad(lower[i], lower[j], upper[j], upper[i], outward(i), side, SEAMLESS);
      else mesh.quad(upper[j], upper[i], lower[i], lower[j], outward(i), side, SEAMLESS);
    }
  }
  const [rTop, tTop] = profile[profile.length - 1];
  if (rTop > 0) {
    const cap = ring(rTop, tTop);
    const middle = at(mx, minY + tTop * height, mz);
    for (let i = 0; i < ROUND_SIDES; i++) {
      const j = (i + 1) % ROUND_SIDES;
      mesh.quad(middle, cap[i], cap[j], cap[j], [0, 1, 0], top, SEAMLESS | (studded ? STUDDED : 0));
    }
  }
}
