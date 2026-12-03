import { PLATE_HEIGHT, getPart } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { DIRS, axisOf, bit, dirByName, signOf } from '../core/dirs.ts';
import type { Axis, Dir, DirName, Vec3 } from '../core/dirs.ts';
import { frameTurn, inverse, turnVector } from '../core/turns.ts';
import { World } from '../core/world.ts';
import type { Box, Solid } from '../core/world.ts';

/**
 * Chambers are authored as slabs: axis-aligned boxes of real pieces whose studs all face one
 * way. Each slab is one solid for the physics and is filled with plates, bricks and tiles for
 * drawing, built the ordinary way (studs up) in a frame stood on the slab's face, so a wall of
 * studs is just a floor turned on its side.
 */

/** LDraw colours for the chamber palette. */
export const PALETTE = Object.freeze({
  /** The insides of thick slabs, seen on their sides: sand blue. */
  body: 379,
  accent: 25, // orange: things you use
  plate: 10, // bright green: switches
  pocket: 4, // red: your own bricks
  smooth: 72,
  /** Magenta: a gravity cube, which falls the way you do. */
  follower: 26,
  /** Lime: a timed button. */
  button: 27,
  /** Black: beam emitters and receivers. */
  optics: 0,
  /** Dark grey: switchable studs while they are switched off. */
  off: 72,
});

/**
 * Studs are coloured by the way they face, so the colour underfoot says which way is down:
 * floors bright light yellow, ceilings medium lavender, east and west walls medium azure, north
 * and south walls coral. The note when gravity turns uses the same colours.
 */
export const DIR_COLORS: readonly number[] = [322, 322, 226, 30, 353, 353];

/** Smooth tiles are an icy mosaic of blues: they are as slippery as they look. */
const MOSAIC = [379, 73, 212, 379, 73, 323, 212, 379];

function mosaic(x: number, z: number, face: Dir) {
  let h =
    Math.imul(Math.round(x * 7) + 101, 73856093) ^ Math.imul(Math.round(z * 7) + 37, 19349663);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) ^ face;
  return MOSAIC[(((h >>> 0) % MOSAIC.length) + MOSAIC.length) % MOSAIC.length];
}

/** A piece to draw: a box in the chamber with its studs facing `face`. */
export interface Piece {
  partId: string;
  color: number;
  min: Vec3;
  max: Vec3;
  face: Dir;
}

export interface Group {
  id: string;
  pieces: Piece[];
  solids: Solid[];
}

export interface PlateSpec {
  id: string;
  solid: Solid;
  face: Dir;
  pieces: Piece[];
}

export interface DoorSpec {
  id: string;
  group: Group;
  /** Opens while every listed switch is on (`!id`: while it is off). */
  opensWith: string[];
  /** A bridge rather than a door: there only while the plates are down. */
  invert: boolean;
}

/** A switch that stays on for `seconds` after it is stepped on (or a cube lands on it). */
export interface ButtonSpec {
  id: string;
  solid: Solid;
  face: Dir;
  pieces: Piece[];
  seconds: number;
}

/**
 * An emitter firing a grid of beams, one per stud of its face, along `dir`. Each beam runs on
 * until the first solid in its way, so bricks and cubes cast shadows; anything else it meets,
 * the minifigure included, is caught as if by a laser.
 */
export interface BeamSpec {
  emitter: Solid;
  dir: Dir;
  /** One stud square per beam, flat on the emitter's face. */
  cells: Box[];
  /** Switched off while every listed switch is on. */
  offWith: string[];
  pieces: Piece[];
}

/** A target that is on while a beam reaches it. */
export interface ReceiverSpec {
  id: string;
  solid: Solid;
  face: Dir;
  pieces: Piece[];
}

export interface LaserSpec {
  box: Box;
  /** Switched off while every listed plate is held down. */
  offWith: string[];
}

export interface RotorSpec {
  id: string;
  group: Group;
  pivot: Vec3;
  axis: Axis;
  /** Quarter turns per trigger, signed. */
  quarters: number;
  /** Turns each time this plate goes down. */
  trigger: string;
  /** A turn back when the plate comes up again (a hinge that flips while weighted). */
  returns: boolean;
}

export interface PocketCounts {
  bracket: number;
  plate: number;
  tile: number;
}

export interface Spawn {
  pos: Vec3;
  up: Dir;
  /** The way the camera faces, across `up`. */
  facing: Dir;
}

export interface Chamber {
  id: string;
  title: string;
  intro: string;
  world: World;
  pieces: Piece[];
  groups: Group[];
  plates: PlateSpec[];
  doors: DoorSpec[];
  lasers: LaserSpec[];
  rotors: RotorSpec[];
  cubes: CubeSpawn[];
  buttons: ButtonSpec[];
  beams: BeamSpec[];
  receivers: ReceiverSpec[];
  /** Switchable studs: set B grips while every switch in `phaseWith` is on, set A otherwise. */
  phases: { a: Piece[]; b: Piece[] };
  phaseWith: string[];
  /** Glowing light strips, drawn only. */
  lights: Box[];
  exit: Box;
  spawn: Spawn;
  pocket: PocketCounts;
  bounds: Box;
}

export interface CubeSpawn extends Spawn {
  /** A gravity cube: always falls the way the minifigure is standing. */
  follows: boolean;
}

export interface ChamberSpec {
  id: string;
  title: string;
  intro: string;
  spawn: { pos: Vec3; up: DirName; facing: DirName };
  pocket?: Partial<PocketCounts>;
  build: (builder: ChamberBuilder) => void;
}

interface Size {
  id: string;
  w: number;
  d: number;
}

function sizes(list: string) {
  return list
    .split(' ')
    .map((entry) => {
      const [id, size] = entry.split(':');
      const [w, d] = size.split('x').map(Number);
      return { id, w, d };
    })
    .sort((a, b) => b.w * b.d - a.w * a.d || b.d - a.d);
}

const PLATES = sizes(
  '3024:1x1 3023b:1x2 3623:1x3 3710:1x4 3666:1x6 3460:1x8 3022:2x2 3021:2x3 3020:2x4 3795:2x6 3034:2x8 3832:2x10 2445:2x12 4282:2x16 3031:4x4 3032:4x6 3035:4x8 3030:4x10 3029:4x12 3958:6x6 3036:6x8 3033:6x10 3028:6x12 3027:6x16 41539:8x8 92438:8x16 91405:16x16',
);
const BRICKS = sizes(
  '3005:1x1 3004:1x2 3622:1x3 3010:1x4 3009:1x6 3008:1x8 6111:1x10 6112:1x12 2465:1x16 3003:2x2 3002:2x3 3001:2x4 2456:2x6 3007:2x8 3006:2x10 2356:4x6 6212:4x10 4202:4x12 4201:8x8 4204:8x16',
);
// Small tiles only, so a smooth face reads as a mosaic.
const TILES = sizes('3070b:1x1 3069b:1x2 2431:1x4 3068b:2x2 87079:2x4 1751:4x4');

/** Every part a slab can be filled with, for loading up front (generated rooms use any). */
export const SLAB_PART_IDS: readonly string[] = [...PLATES, ...BRICKS, ...TILES].map(
  (size) => size.id,
);

/** Covers a w × d grid with as few pieces as greed finds, biggest first. */
function tile(w: number, d: number, list: readonly Size[]) {
  const used = new Uint8Array(w * d);
  const out: { id: string; x: number; z: number; w: number; d: number }[] = [];
  const free = (x: number, z: number, sw: number, sd: number) => {
    if (x + sw > w || z + sd > d) return false;
    for (let i = x; i < x + sw; i++)
      for (let j = z; j < z + sd; j++) if (used[j * w + i]) return false;
    return true;
  };
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++) {
      if (used[z * w + x]) continue;
      for (const size of list) {
        const options: [number, number][] = [
          [size.w, size.d],
          [size.d, size.w],
        ];
        const fit = options.find(([sw, sd]) => free(x, z, sw, sd));
        if (!fit) continue;
        const [sw, sd] = fit;
        for (let i = x; i < x + sw; i++) for (let j = z; j < z + sd; j++) used[j * w + i] = 1;
        out.push({ id: size.id, x, z, w: sw, d: sd });
        break;
      }
    }
  return out;
}

export type Finish = 'studs' | 'smooth';
export type Material = 'plate' | 'brick';

export interface SlabOptions {
  /** The face's colour (by default by its direction, or a mosaic for tiles), and the body's too if `body` isn't given. */
  color?: number;
  /** The colour of the layers under the face. */
  body?: number;
  /** Studs on the face, or tiles: smooth and slippery. */
  finish?: Finish;
  /** Bricks for thick slabs, plates for thin ones. */
  material?: Material;
  /** Extra faces that count as studded, for pieces whose sides carry studs. */
  sideStuds?: DirName[];
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * The pieces filling a box with studs facing `face`: built in a frame where `face` is up, the
 * box's other sides gridded on whole studs and its depth on whole plates.
 */
export function fillPieces(min: Vec3, max: Vec3, face: Dir, options: SlabOptions = {}): Piece[] {
  const turn = frameTurn(face);
  const back = inverse(turn);
  const a = turnVector(back, min);
  const b = turnVector(back, max);
  const lmin = [0, 1, 2].map((i) => round(Math.min(a[i], b[i])));
  const lmax = [0, 1, 2].map((i) => round(Math.max(a[i], b[i])));
  const w = Math.round(lmax[0] - lmin[0]);
  const d = Math.round(lmax[2] - lmin[2]);
  // Across its face a slab must be whole studs: rounded, its pieces would overlap the next
  // slab's and the two would fight for the same pixels.
  if (Math.abs(w - (lmax[0] - lmin[0])) > 1e-3 || Math.abs(d - (lmax[2] - lmin[2])) > 1e-3)
    throw new Error(
      `A slab facing ${face} must be whole studs across its face: ${[min, max].join(' → ')}`,
    );
  let plates = Math.round((lmax[1] - lmin[1]) / PLATE_HEIGHT);
  if (w <= 0 || d <= 0 || plates <= 0) return [];
  const smooth = options.finish === 'smooth';
  const body = options.body ?? options.color ?? PALETTE.body;
  const pieces: Piece[] = [];
  let y = lmin[1];
  let remaining = plates;
  const layer = (list: readonly Size[], height: number) => {
    remaining -= height;
    const isTop = remaining <= 0;
    for (const cell of tile(w, d, list)) {
      const color = !isTop
        ? body
        : (options.color ??
          (smooth ? mosaic(lmin[0] + cell.x, lmin[2] + cell.z, face) : DIR_COLORS[face]));
      const localMin = [lmin[0] + cell.x, y, lmin[2] + cell.z];
      const localMax = [
        lmin[0] + cell.x + cell.w,
        y + height * PLATE_HEIGHT,
        lmin[2] + cell.z + cell.d,
      ];
      const p = turnVector(turn, localMin);
      const q = turnVector(turn, localMax);
      pieces.push({
        partId: cell.id,
        color,
        min: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2])],
        max: [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])],
        face,
      });
    }
    y = round(y + height * PLATE_HEIGHT);
  };
  const top = smooth ? 1 : 0;
  while (plates - top >= 3 && options.material === 'brick') {
    layer(BRICKS, 3);
    plates -= 3;
  }
  while (plates - top > 0) {
    layer(PLATES, 1);
    plates -= 1;
  }
  if (smooth) layer(TILES, 1);
  return pieces;
}

/** A piece as an engine brick in its face's frame, for drawing (with a build area of 0). */
export function pieceBrick(piece: Piece, id: string): Brick {
  const back = inverse(frameTurn(piece.face));
  const a = turnVector(back, piece.min);
  const b = turnVector(back, piece.max);
  const lmin = [0, 1, 2].map((i) => round(Math.min(a[i], b[i])));
  const lmax = [0, 1, 2].map((i) => round(Math.max(a[i], b[i])));
  const part = getPart(piece.partId);
  const width = Math.round(lmax[0] - lmin[0]);
  const rotation: Rotation = width === part.width ? 0 : 90;
  return {
    id,
    partId: piece.partId,
    color: piece.color,
    x: lmin[0],
    y: Math.round(lmin[1] / PLATE_HEIGHT),
    // The scene's z runs against the grid's: a grid z covers scene z from -(z + depth) to -z.
    z: -lmax[2],
    rotation,
  };
}

const toDir = (name: DirName | Dir) => (typeof name === 'number' ? name : dirByName(name));

export class ChamberBuilder {
  readonly world = new World();
  readonly pieces: Piece[] = [];
  readonly groups: Group[] = [];
  readonly plates: PlateSpec[] = [];
  readonly doors: DoorSpec[] = [];
  readonly lasers: LaserSpec[] = [];
  readonly rotors: RotorSpec[] = [];
  readonly cubes: CubeSpawn[] = [];
  readonly buttons: ButtonSpec[] = [];
  readonly beams: BeamSpec[] = [];
  readonly receivers: ReceiverSpec[] = [];
  readonly phases: { a: Piece[]; b: Piece[] } = { a: [], b: [] };
  phaseSwitches: string[] = [];
  readonly lights: Box[] = [];
  exitBox: Box | null = null;
  private current: Group | null = null;
  private currentPhase: 'a' | 'b' | null = null;

  /**
   * A slab of pieces filling `min`–`max` with its studs (or tiles) facing `face`. Returns its
   * solid.
   */
  slab(min: Vec3, max: Vec3, face: DirName | Dir, options: SlabOptions = {}): Solid {
    const dir = toDir(face);
    const pieces = fillPieces(min, max, dir, options);
    let studs = options.finish === 'smooth' ? 0 : bit(dir);
    for (const side of options.sideStuds ?? []) studs |= bit(dirByName(side));
    const owner = this.current?.id ?? 'chamber';
    const solid = this.world.add(min, max, studs, owner);
    if (this.currentPhase && studs) {
      solid.phase = this.currentPhase;
      solid.studsOn = studs;
      this.phases[this.currentPhase].push(...pieces);
    } else (this.current?.pieces ?? this.pieces).push(...pieces);
    this.current?.solids.push(solid);
    return solid;
  }

  /**
   * A slab whose face is smooth tiles except for studded `patches` (boxes whose extents across
   * the face pick out the studded cells): a wall with a stud strip inlaid flush.
   */
  panel(
    min: Vec3,
    max: Vec3,
    face: DirName,
    patches: { min: Vec3; max: Vec3 }[],
    { color, studColor }: { color?: number; studColor?: number } = {},
  ) {
    const dir = dirByName(face);
    const n = axisOf(dir);
    const [a, b] = n === 0 ? [1, 2] : n === 1 ? [0, 2] : [0, 1];
    const cuts = (axis: number) =>
      [
        ...new Set([
          min[axis],
          max[axis],
          ...patches.flatMap((patch) => [patch.min[axis], patch.max[axis]]),
        ]),
      ]
        .filter((v) => v >= min[axis] && v <= max[axis])
        .sort((x, y) => x - y);
    const ca = cuts(a);
    const cb = cuts(b);
    for (let i = 0; i + 1 < ca.length; i++) {
      // Runs of cells along b with the same finish become one slab.
      let start = 0;
      const studdedAt = (j: number) => {
        const mid = [0, 0, 0];
        mid[a] = (ca[i] + ca[i + 1]) / 2;
        mid[b] = (cb[j] + cb[j + 1]) / 2;
        return patches.some(
          (patch) =>
            mid[a] > patch.min[a] &&
            mid[a] < patch.max[a] &&
            mid[b] > patch.min[b] &&
            mid[b] < patch.max[b],
        );
      };
      for (let j = 1; j <= cb.length - 1; j++) {
        if (j < cb.length - 1 && studdedAt(j) === studdedAt(start)) continue;
        const lo: Vec3 = [...min];
        const hi: Vec3 = [...max];
        lo[a] = ca[i];
        hi[a] = ca[i + 1];
        lo[b] = cb[start];
        hi[b] = cb[j];
        const studs = studdedAt(start);
        this.slab(lo, hi, dir, studs ? { color: studColor } : { finish: 'smooth', color });
        start = j;
      }
    }
  }

  /**
   * A closed room inside `min`–`max` (the open space), walls `thickness` thick outside it,
   * studded on the inside faces listed (all by default) and smooth on the rest.
   */
  room(
    min: Vec3,
    max: Vec3,
    {
      studded = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'],
      thickness = PLATE_HEIGHT,
      skip = [],
      lights = true,
    }: {
      studded?: DirName[];
      /** Light strips along the inside edges. */
      lights?: boolean;
      thickness?: number;
      /** Inside faces to leave out, to build them by hand. */
      skip?: DirName[];
    } = {},
  ) {
    const t = thickness;
    for (const dir of DIRS) {
      const axis = axisOf(dir);
      // The wall whose inside face points `dir` lies on the opposite side of the room.
      const inward = dir;
      const name = (['+X', '-X', '+Y', '-Y', '+Z', '-Z'] as const)[inward];
      if (skip.includes(name)) continue;
      const lo: Vec3 = [...min];
      const hi: Vec3 = [...max];
      // Each wall covers just its own face of the room, so it stays whole studs across; the
      // walls meet along the inside edges, where the light strips run.
      if (signOf(inward) > 0) {
        hi[axis] = min[axis];
        lo[axis] = min[axis] - t;
      } else {
        lo[axis] = max[axis];
        hi[axis] = max[axis] + t;
      }
      const studs = studded.includes(name);
      this.slab(lo, hi, inward, { finish: studs ? 'studs' : 'smooth' });
    }
    if (lights) this.edgeLights(min, max);
  }

  /** Glowing strips tucked into the twelve inside edges of a box of space. */
  edgeLights(min: Vec3, max: Vec3, size = 0.3) {
    for (let axis = 0; axis < 3; axis++) {
      const [a, b] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
      for (const ea of [0, 1])
        for (const eb of [0, 1]) {
          const lo: Vec3 = [...min];
          const hi: Vec3 = [...max];
          if (ea) lo[a] = max[a] - size;
          else hi[a] = min[a] + size;
          if (eb) lo[b] = max[b] - size;
          else hi[b] = min[b] + size;
          this.lights.push({ min: lo, max: hi });
        }
    }
  }

  /** A pressure plate: a studded switch tile 2 × 2 (or `size`) on a face. */
  plate(id: string, min: Vec3, max: Vec3, face: DirName) {
    const dir = dirByName(face);
    const solid = this.world.add(min, max, bit(dir), `plate:${id}`);
    const pieces = fillPieces(min, max, dir, { color: PALETTE.plate });
    this.plates.push({ id, solid, face: dir, pieces });
    return solid;
  }

  /** Pieces that move together: a door or a turntable. */
  group(id: string, build: () => void): Group {
    const group: Group = { id, pieces: [], solids: [] };
    const outer = this.current;
    this.current = group;
    build();
    this.current = outer;
    this.groups.push(group);
    return group;
  }

  door(id: string, opensWith: string[], build: () => void, { invert = false } = {}) {
    const group = this.group(`door:${id}`, build);
    this.doors.push({ id, group, opensWith, invert });
  }

  rotor(
    id: string,
    options: { pivot: Vec3; axis: Axis; quarters: number; trigger: string; returns?: boolean },
    build: () => void,
  ) {
    const group = this.group(`rotor:${id}`, build);
    this.rotors.push({ id, group, returns: false, ...options });
  }

  laser(min: Vec3, max: Vec3, offWith: string[] = []) {
    this.lasers.push({ box: { min, max }, offWith });
  }

  cube(pos: Vec3, up: DirName = '+Y', { follows = false } = {}) {
    this.cubes.push({ pos, up: dirByName(up), facing: 4, follows });
  }

  /** A gravity cube: it always falls the way the minifigure is standing. */
  gravityCube(pos: Vec3, up: DirName = '+Y') {
    this.cube(pos, up, { follows: true });
  }

  /** A timed button: a lime switch tile that stays on for `seconds` once stepped on. */
  button(id: string, min: Vec3, max: Vec3, face: DirName, seconds = 5) {
    const dir = dirByName(face);
    const solid = this.world.add(min, max, bit(dir), `button:${id}`);
    const pieces = fillPieces(min, max, dir, { color: PALETTE.button });
    this.buttons.push({ id, solid, face: dir, pieces, seconds });
    return solid;
  }

  /**
   * A beam emitter: a smooth black block filling `min`–`max`, firing one beam per stud of its
   * face that points `dir`. Off while every switch in `offWith` is on.
   */
  beam(min: Vec3, max: Vec3, dir: DirName, { offWith = [] }: { offWith?: string[] } = {}) {
    const d = dirByName(dir);
    const axis = axisOf(d);
    const emitter = this.world.add(min, max, 0, 'emitter');
    const plane = signOf(d) > 0 ? max[axis] : min[axis];
    const [a, b] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
    const cells: Box[] = [];
    for (let i = min[a]; i < max[a] - 1e-6; i++)
      for (let j = min[b]; j < max[b] - 1e-6; j++) {
        const lo: Vec3 = [0, 0, 0];
        const hi: Vec3 = [0, 0, 0];
        lo[axis] = hi[axis] = plane;
        lo[a] = i;
        hi[a] = Math.min(i + 1, max[a]);
        lo[b] = j;
        hi[b] = Math.min(j + 1, max[b]);
        cells.push({ min: lo, max: hi });
      }
    const pieces = fillPieces(min, max, d, { color: PALETTE.optics, finish: 'smooth' });
    this.beams.push({ emitter, dir: d, cells, offWith, pieces });
    return emitter;
  }

  /** A beam receiver: a smooth black target block whose face `face` lights up while hit. */
  receiver(id: string, min: Vec3, max: Vec3, face: DirName) {
    const dir = dirByName(face);
    const solid = this.world.add(min, max, 0, `receiver:${id}`);
    const pieces = fillPieces(min, max, dir, { color: PALETTE.optics, finish: 'smooth' });
    this.receivers.push({ id, solid, face: dir, pieces });
    return solid;
  }

  /**
   * Switchable studs: the studded slabs built inside belong to set `which`. Set A grips until
   * every switch passed to `phaseWith` is on; then set B does instead.
   */
  phase(which: 'a' | 'b', build: () => void) {
    const outer = this.currentPhase;
    this.currentPhase = which;
    build();
    this.currentPhase = outer;
  }

  /** The switches that turn set B's studs on (and set A's off) while they are all on. */
  phaseWith(...ids: string[]) {
    this.phaseSwitches = ids;
  }

  exit(min: Vec3, max: Vec3) {
    this.exitBox = { min, max };
  }
}

export function buildChamber(spec: ChamberSpec): Chamber {
  const builder = new ChamberBuilder();
  spec.build(builder);
  const { world } = builder;
  const bounds: Box = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };
  for (const solid of world.solids)
    for (let i = 0; i < 3; i++) {
      bounds.min[i] = Math.min(bounds.min[i], solid.min[i]);
      bounds.max[i] = Math.max(bounds.max[i], solid.max[i]);
    }
  return {
    id: spec.id,
    title: spec.title,
    intro: spec.intro,
    world,
    pieces: builder.pieces,
    groups: builder.groups,
    plates: builder.plates,
    doors: builder.doors,
    lasers: builder.lasers,
    rotors: builder.rotors,
    cubes: builder.cubes,
    buttons: builder.buttons,
    beams: builder.beams,
    receivers: builder.receivers,
    phases: builder.phases,
    phaseWith: builder.phaseSwitches,
    lights: builder.lights,
    exit: builder.exitBox ?? { min: [0, -100, 0], max: [0, -100, 0] },
    spawn: {
      pos: spec.spawn.pos,
      up: dirByName(spec.spawn.up),
      facing: dirByName(spec.spawn.facing),
    },
    pocket: { bracket: 0, plate: 0, tile: 0, ...spec.pocket },
    bounds,
  };
}
