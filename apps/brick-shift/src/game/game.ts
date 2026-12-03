import { Matrix4, Quaternion, Vector3 } from 'three';
import { across, axisOf, bit, nearestDir, signOf, vectorOf } from '../core/dirs.ts';
import { PY, PZ } from '../core/dirs.ts';
import type { Dir, Vec3 } from '../core/dirs.ts';
import { aboutAxis, turnDir, turnVector } from '../core/turns.ts';
import type { Turn } from '../core/turns.ts';
import { boxCenter, boxOf, createBody, stepBody } from '../core/body.ts';
import type { Body, GravityTurn } from '../core/body.ts';
import { facePlane, hasStuds, overlaps } from '../core/world.ts';
import type { Box, Solid, World } from '../core/world.ts';
import { PALETTE, fillPieces } from '../chambers/builder.ts';
import type {
  BeamSpec,
  Chamber,
  CubeSpawn,
  Piece,
  PocketCounts,
  RotorSpec,
} from '../chambers/builder.ts';

/** The minifigure, in scene units: as in Brick World, four bricks tall. */
export const PLAYER = Object.freeze({
  halfWidth: 0.7,
  height: 4.8,
  eye: 4.2,
  walk: 6,
  run: 9,
  /** How far pocket bricks and cubes can be reached, in studs. */
  reach: 6,
});

export const CUBE_SIZE = 2;
/** How fast drawn cubes catch up with their gravity: about 0.18 s. */
export const ALIGN_RATE = 18;
/** How long the camera and minifigure take to swing round to a new gravity. */
export const GRAVITY_TURN_SECONDS = 0.5;

/** Eases in and out, so a gravity turn starts and settles without a jolt. */
function easeInOutSine(t: number) {
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
}
const TURN_SECONDS = 1.1;
const RESPAWN_SECONDS = 0.9;
/** Landing faster than this (a drop of about 9 studs) knocks the minifigure to pieces. */
export const TUMBLE_SPEED = 19;
/** How long a hard landing keeps the minifigure in pieces, pulling itself together. */
export const TUMBLE_SECONDS = 1.3;
/** How long the minifigure takes to snap itself together after a respawn. */
export const REBUILD_SECONDS = 0.75;
const STEP_LENGTH = 1.25;

export type PocketKind = keyof PocketCounts;
export const POCKET_KINDS: readonly PocketKind[] = ['bracket', 'plate', 'tile'];
export const POCKET_NAMES: Record<PocketKind, string> = {
  bracket: 'Bracket',
  plate: 'Plate 2×4',
  tile: 'Tile 2×4',
};

export interface Controls {
  forward: number;
  strafe: number;
  run: boolean;
  jump: boolean;
  /** Pressed this frame. */
  place: boolean;
  grab: boolean;
  recall: boolean;
  /** Hotbar steps this frame. */
  cycle: number;
  /** Look change this frame, in radians. */
  yaw: number;
  pitch: number;
}

export const NO_CONTROLS: Controls = {
  forward: 0,
  strafe: 0,
  run: false,
  jump: false,
  place: false,
  grab: false,
  recall: false,
  cycle: 0,
  yaw: 0,
  pitch: 0,
};

export type GameEvent =
  | { type: 'jump' | 'step' | 'place' | 'pickup' | 'recall' | 'deny' | 'grab' | 'drop' }
  | { type: 'land'; speed: number }
  | { type: 'turn'; kind: GravityTurn['kind'] }
  | { type: 'plate'; on: boolean }
  /** A timed button pressed (on) or run out (off). */
  | { type: 'button'; on: boolean }
  /** A beam reaching a receiver (on) or no longer (off). */
  | { type: 'receiver'; on: boolean }
  /** The switchable studs swapping over: `b` when set B now grips. */
  | { type: 'phase'; b: boolean }
  | { type: 'rotor' }
  /** A laser caught something; `player` when it was the minifigure, which flies apart. */
  | { type: 'shatter'; at: Vec3; colors: number[]; player?: boolean }
  /** Landed hard enough to fall to pieces where it stands. */
  | { type: 'tumble'; speed: number }
  | { type: 'respawn' }
  | { type: 'complete' };

export interface Cube {
  index: number;
  body: Body;
  solid: Solid;
  spawn: CubeSpawn;
  /** A gravity cube: falls the way the minifigure stands. */
  follows: boolean;
  carried: boolean;
  /** The drawn orientation, catching up with its gravity. */
  view: Quaternion;
}

export interface PlacedPocket {
  kind: PocketKind;
  solid: Solid;
  pieces: Piece[];
  key: number;
}

export interface Ghost {
  kind: PocketKind;
  box: Box;
  pieces: Piece[];
  valid: boolean;
  studs: number;
}

interface Swing {
  rotor: RotorSpec;
  quarters: number;
  elapsed: number;
  riders: { body: Body; start: Vec3; cube?: Cube }[];
  frameStart: Quaternion | null;
}

const unit = (dir: Dir) => new Vector3(...vectorOf(dir));

/** A facing across `up`: `facing` itself unless it runs along `up`. */
export function facingAcross(up: Dir, facing: Dir): Dir {
  if (axisOf(up) !== axisOf(facing)) return facing;
  return axisOf(up) === 1 ? PZ : PY;
}

/** One beam of an emitter as it stands this frame: its box, and what stopped it. */
export interface BeamCell {
  min: Vec3;
  max: Vec3;
  hit: Solid | null;
}

/** How far a beam runs when nothing stops it (the chamber's walls always do). */
const BEAM_REACH = 200;

/**
 * Where each beam of an emitter runs: from its face along its direction to the first enabled
 * solid overlapping the beam's square, so anything in the way casts a shadow.
 */
export function castBeam(
  world: World,
  beam: BeamSpec,
  ignore: (solid: Solid) => boolean = () => false,
  /** A disabled solid that blocks all the same: a cube being carried. */
  also?: Solid,
): BeamCell[] {
  const axis = axisOf(beam.dir);
  const sign = signOf(beam.dir);
  const others = across(axis);
  const margin = 0.02;
  return beam.cells.map((cell) => {
    const start = cell.min[axis];
    let best = BEAM_REACH;
    let hit: Solid | null = null;
    for (const solid of world.solids) {
      if ((!solid.enabled && solid !== also) || solid === beam.emitter || ignore(solid)) continue;
      if (
        others.some(
          (other) =>
            solid.min[other] >= cell.max[other] - margin ||
            solid.max[other] <= cell.min[other] + margin,
        )
      )
        continue;
      const far = sign > 0 ? solid.max[axis] - start : start - solid.min[axis];
      if (far <= 1e-6) continue;
      const near = Math.max(0, sign > 0 ? solid.min[axis] - start : start - solid.max[axis]);
      if (near < best) {
        best = near;
        hit = solid;
      }
    }
    const min: Vec3 = [...cell.min];
    const max: Vec3 = [...cell.max];
    if (sign > 0) max[axis] = start + best;
    else min[axis] = start - best;
    return { min, max, hit };
  });
}

/** Rounds a quarter-turn quaternion back onto its exact rotation. */
function snapQuaternion(q: Quaternion) {
  const m = new Matrix4().makeRotationFromQuaternion(q);
  const e = m.elements;
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i]);
  return q.setFromRotationMatrix(m);
}

export function turnQuaternion(turn: Turn) {
  const m = new Matrix4().set(
    turn[0],
    turn[1],
    turn[2],
    0,
    turn[3],
    turn[4],
    turn[5],
    0,
    turn[6],
    turn[7],
    turn[8],
    0,
    0,
    0,
    0,
    1,
  );
  return new Quaternion().setFromRotationMatrix(m);
}

/** A frame standing local +Y on `up` and facing local -Z along `facing`. */
export function frameQuaternion(up: Dir, facing: Dir) {
  const y = unit(up);
  const back = unit(facing).negate();
  const x = new Vector3().crossVectors(y, back);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, back));
}

function rotateAbout(point: Vec3, pivot: Vec3, turn: Turn): Vec3 {
  const r = turnVector(turn, [point[0] - pivot[0], point[1] - pivot[1], point[2] - pivot[2]]);
  return [r[0] + pivot[0], r[1] + pivot[1], r[2] + pivot[2]];
}

function rotateBox(box: Box, pivot: Vec3, turn: Turn): Box {
  const a = rotateAbout(box.min, pivot, turn);
  const b = rotateAbout(box.max, pivot, turn);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    min: [r(Math.min(a[0], b[0])), r(Math.min(a[1], b[1])), r(Math.min(a[2], b[2]))],
    max: [r(Math.max(a[0], b[0])), r(Math.max(a[1], b[1])), r(Math.max(a[2], b[2]))],
  };
}

function rotateStuds(studs: number, turn: Turn) {
  let out = 0;
  for (let dir = 0 as Dir; dir < 6; dir = (dir + 1) as Dir)
    if (studs & bit(dir)) out |= bit(turnDir(turn, dir));
  return out;
}

/**
 * One chamber in play: the minifigure and its camera rig, weighted cubes, the pocket hotbar,
 * plates, doors, lasers and turntables. Pure logic: the view reads it each frame.
 */
export class Game {
  readonly chamber: Chamber;
  readonly player: Body;
  readonly playerSolid: Solid;
  readonly cubes: Cube[] = [];
  readonly placed: PlacedPocket[] = [];
  readonly pocket: PocketCounts;
  slot = 0;
  ghost: Ghost | null = null;
  /** The camera's gravity frame: local +Y is the player's up. */
  readonly frame = new Quaternion();
  /** The drawn frame, slerping after `frame`. */
  readonly view = new Quaternion();
  /** How far the drawn minifigure trails its feet after a turn, easing to nothing. */
  readonly offset = new Vector3();
  /** The gravity turn being drawn: where the view and the figure's offset started, and how far along. */
  private viewTurn: {
    from: Quaternion;
    axis: Vector3;
    angle: number;
    offset: Vector3;
    elapsed: number;
  } | null = null;
  yaw = 0;
  pitch = 0;
  /** Which switches are on: plates held down, buttons still running, receivers lit. */
  pressed = new Set<string>();
  /** Seconds each timed button has left. */
  readonly buttonLeft = new Map<string, number>();
  /** Each emitter's beams as they run this frame (empty while it is off). */
  beamCells: BeamCell[][] = [];
  /** Whether the switchable studs' set B grips (set A does otherwise). */
  phaseB = false;
  /** Each rotor's turn so far, in quarters, and the swing in progress. */
  readonly rotorQuarters = new Map<string, number>();
  swing: Swing | null = null;
  /** Each rotor's pieces where they now stand. */
  readonly rotorPieces = new Map<string, Piece[]>();
  /** Seconds left in pieces after a laser, before coming back. */
  shattered = 0;
  /**
   * The minifigure in pieces and pulling itself back together, after a hard landing or a
   * respawn: no steering or building until it is done.
   */
  downed: { kind: 'tumble' | 'rebuild'; left: number; total: number } | null = null;
  complete = false;
  time = 0;
  events: GameEvent[] = [];
  /** Bumped when pocket bricks or rotors change, for the view to redraw them. */
  revision = 0;
  /** Where the crosshair's ray starts and points, when the view's camera differs from the eye. */
  aimOrigin: Vector3 | null = null;
  aimDirection: Vector3 | null = null;
  private stride = 0;
  private placeKey = 0;
  private aimHit: { solid: Solid; face: Dir; point: Vec3 } | null = null;

  constructor(chamber: Chamber) {
    this.chamber = chamber;
    this.pocket = { ...chamber.pocket };
    const { spawn } = chamber;
    this.player = createBody(spawn.pos, spawn.up, PLAYER.halfWidth, PLAYER.height);
    this.playerSolid = chamber.world.add([0, 0, 0], [0, 0, 0], 0, 'player');
    this.syncPlayerSolid();
    this.frame.copy(frameQuaternion(spawn.up, spawn.facing));
    this.view.copy(this.frame);
    chamber.cubes.forEach((cubeSpawn, index) => {
      const body = createBody(cubeSpawn.pos, cubeSpawn.up, CUBE_SIZE / 2, CUBE_SIZE);
      body.traction = 0.17;
      const box = boxOf(body);
      const solid = chamber.world.add(box.min, box.max, 0b111111, `cube:${index}`);
      this.cubes.push({
        index,
        body,
        solid,
        spawn: cubeSpawn,
        follows: cubeSpawn.follows,
        carried: false,
        view: frameQuaternion(cubeSpawn.up, facingAcross(cubeSpawn.up, cubeSpawn.facing)),
      });
      body.locked = cubeSpawn.follows;
    });
    for (const button of chamber.buttons) this.buttonLeft.set(button.id, 0);
    this.applyPhase();
    this.updateBeams();
    for (const rotor of chamber.rotors) {
      this.rotorQuarters.set(rotor.id, 0);
      this.rotorPieces.set(rotor.id, rotor.group.pieces);
    }
    this.slot = Math.max(
      0,
      POCKET_KINDS.findIndex((kind) => this.pocket[kind] > 0),
    );
  }

  get up() {
    return unit(this.player.up);
  }

  /** The way the camera looks, from the logical frame. */
  lookQuaternion(frame: Quaternion = this.frame) {
    return frame
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.yaw))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.pitch));
  }

  eye(): Vector3 {
    return new Vector3(...this.player.pos).addScaledVector(this.up, PLAYER.eye);
  }

  /** Where the drawn minifigure's feet are. */
  viewFeet(): Vector3 {
    return new Vector3(...this.player.pos).add(this.offset);
  }

  carried(): Cube | undefined {
    return this.cubes.find((cube) => cube.carried);
  }

  update(dt: number, controls: Controls) {
    this.time += dt;
    this.yaw -= controls.yaw;
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch - controls.pitch));
    const blend = 1 - Math.exp(-ALIGN_RATE * dt);
    this.updateViewTurn(dt);
    for (const cube of this.cubes)
      cube.view.slerp(
        frameQuaternion(cube.body.up, facingAcross(cube.body.up, cube.spawn.facing)),
        blend,
      );
    if (this.complete) return;

    if (this.shattered > 0) {
      this.shattered -= dt;
      if (this.shattered <= 0) this.respawn();
      return;
    }

    if (this.swing) this.updateSwing(dt);

    const downed = this.downed;
    if (downed) {
      downed.left -= dt;
      if (downed.left <= 0) this.downed = null;
    }
    this.updatePlayer(dt, downed ? { ...controls, forward: 0, strafe: 0, jump: false } : controls);
    this.updateCubes(dt);
    this.updateBeams();
    this.updateSwitches(dt);
    this.updateHazards();
    if (downed) this.ghost = null;
    else this.updatePocket(controls);

    if (overlaps(boxOf(this.player), this.chamber.exit)) {
      this.complete = true;
      this.events.push({ type: 'complete' });
    }
  }

  private riding(body: Body) {
    return this.swing?.riders.some((rider) => rider.body === body) ?? false;
  }

  private updatePlayer(dt: number, controls: Controls) {
    const player = this.player;
    if (this.riding(player)) return;
    const look = this.frame
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.yaw));
    const forward = new Vector3(0, 0, -1).applyQuaternion(look);
    const right = new Vector3(1, 0, 0).applyQuaternion(look);
    const move = forward.multiplyScalar(controls.forward).addScaledVector(right, controls.strafe);
    if (move.lengthSq() > 1) move.normalize();
    move.multiplyScalar(controls.run ? PLAYER.run : PLAYER.walk);
    const before = new Vector3(...player.pos);
    const viewBefore = this.viewFeet();
    const result = stepBody(
      player,
      this.chamber.world,
      { move: move.toArray() as Vec3, jump: controls.jump },
      dt,
      (solid) => solid === this.playerSolid,
    );
    if (result.jumped) this.events.push({ type: 'jump' });
    if (result.landed > 3) this.events.push({ type: 'land', speed: result.landed });
    if (result.landed > TUMBLE_SPEED && !this.downed) {
      this.downed = { kind: 'tumble', left: TUMBLE_SECONDS, total: TUMBLE_SECONDS };
      this.events.push({ type: 'tumble', speed: result.landed });
    }
    if (result.turned) {
      this.turnFrame(result.turned);
      // The drawn figure swings round from where it was rather than jumping.
      this.offset.copy(viewBefore).sub(new Vector3(...player.pos));
      this.startViewTurn();
      this.events.push({ type: 'turn', kind: result.turned.kind });
    } else if (player.grounded) {
      this.stride += before.distanceTo(new Vector3(...player.pos));
      if (this.stride > STEP_LENGTH) {
        this.stride = 0;
        this.events.push({ type: 'step' });
      }
    }
    this.syncPlayerSolid();
    const c = boxCenter(boxOf(player));
    const { bounds } = this.chamber;
    const margin = 24;
    if (c.some((v, i) => v < bounds.min[i] - margin || v > bounds.max[i] + margin)) this.respawn();
  }

  /** Swings the camera's frame round with a gravity turn. */
  private turnFrame(turned: GravityTurn) {
    const from = unit(turned.from);
    const to = unit(turned.to);
    let delta: Quaternion;
    if (from.dot(to) < -0.5) {
      // End over end: about the camera's own sideways axis, so the view flips forward.
      const right = new Vector3(1, 0, 0).applyQuaternion(this.lookQuaternion());
      const axis = unit(nearestDir(right.toArray(), axisOf(turned.from)));
      delta = new Quaternion().setFromAxisAngle(axis, Math.PI);
    } else delta = new Quaternion().setFromUnitVectors(from, to);
    this.frame.premultiply(delta);
    snapQuaternion(this.frame);
  }

  /**
   * Starts an eased swing of the drawn view from where it is now onto the logical frame, about
   * the single axis between them (so an end-over-end flip turns the way `turnFrame` chose).
   */
  private startViewTurn() {
    const delta = this.frame.clone().multiply(this.view.clone().invert());
    if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
    const angle = 2 * Math.acos(Math.min(1, delta.w));
    const axis = new Vector3(delta.x, delta.y, delta.z);
    if (angle < 1e-4 || axis.lengthSq() < 1e-12) {
      this.viewTurn = null;
      this.view.copy(this.frame);
      return;
    }
    this.viewTurn = {
      from: this.view.clone(),
      axis: axis.normalize(),
      angle,
      offset: this.offset.clone(),
      elapsed: 0,
    };
  }

  private updateViewTurn(dt: number) {
    const turn = this.viewTurn;
    if (!turn) {
      this.view.copy(this.frame);
      this.offset.set(0, 0, 0);
      return;
    }
    turn.elapsed += dt;
    const t = turn.elapsed / GRAVITY_TURN_SECONDS;
    if (t >= 1) {
      this.viewTurn = null;
      this.view.copy(this.frame);
      this.offset.set(0, 0, 0);
      return;
    }
    const eased = easeInOutSine(t);
    this.view.setFromAxisAngle(turn.axis, turn.angle * eased).multiply(turn.from);
    this.offset.copy(turn.offset).multiplyScalar(1 - eased);
  }

  private syncPlayerSolid() {
    const box = this.shattered > 0 ? { min: [0, -999, 0], max: [0, -999, 0] } : boxOf(this.player);
    this.playerSolid.min = [...box.min] as Vec3;
    this.playerSolid.max = [...box.max] as Vec3;
  }

  private updateCubes(dt: number) {
    const world = this.chamber.world;
    for (const cube of this.cubes) {
      if (cube.carried) {
        const eye = this.eye();
        const forward = new Vector3(0, 0, -1).applyQuaternion(this.lookQuaternion());
        const centre = eye.addScaledVector(forward, 3);
        const pos = centre.addScaledVector(this.up, -CUBE_SIZE / 2);
        cube.body.pos = pos.toArray() as Vec3;
        cube.body.up = this.player.up;
        continue;
      }
      if (this.riding(cube.body)) continue;
      if (cube.follows && cube.body.up !== this.player.up && this.shattered <= 0)
        this.turnCube(cube, this.player.up);
      stepBody(
        cube.body,
        world,
        { move: [0, 0, 0], jump: false },
        dt,
        (solid) => solid === cube.solid,
      );
      const box = boxOf(cube.body);
      cube.solid.min = box.min;
      cube.solid.max = box.max;
      const c = boxCenter(box);
      const { bounds } = this.chamber;
      if (c.some((v, i) => v < bounds.min[i] - 24 || v > bounds.max[i] + 24)) this.resetCube(cube);
    }
  }

  /** Turns a cube's gravity in place: the same box, falling a new way. */
  private turnCube(cube: Cube, up: Dir) {
    const body = cube.body;
    const centre = new Vector3(...boxCenter(boxOf(body)));
    body.up = up;
    body.pos = centre.addScaledVector(unit(up), -body.height / 2).toArray() as Vec3;
    body.grounded = false;
    body.ground = null;
  }

  private resetCube(cube: Cube) {
    cube.body.pos = [...cube.spawn.pos];
    cube.body.up = cube.spawn.up;
    cube.body.vel = [0, 0, 0];
    cube.carried = false;
    cube.solid.enabled = true;
    const box = boxOf(cube.body);
    cube.solid.min = box.min;
    cube.solid.max = box.max;
  }

  /** Whether a body other than a carried cube stands on `solid`. */
  private standsOn(solid: Solid) {
    return (
      (this.player.grounded && this.player.ground === solid && this.shattered <= 0) ||
      this.cubes.some((cube) => !cube.carried && cube.body.grounded && cube.body.ground === solid)
    );
  }

  /**
   * Plates, buttons and receivers, then what they drive: doors and bridges, turntables and
   * hinges, and the switchable studs.
   */
  private updateSwitches(dt: number) {
    const on = new Set<string>();
    const kinds = new Map<string, 'plate' | 'button' | 'receiver'>();
    for (const plate of this.chamber.plates) {
      kinds.set(plate.id, 'plate');
      if (this.standsOn(plate.solid)) on.add(plate.id);
    }
    for (const button of this.chamber.buttons) {
      kinds.set(button.id, 'button');
      const left = this.standsOn(button.solid)
        ? button.seconds
        : Math.max(0, (this.buttonLeft.get(button.id) ?? 0) - dt);
      this.buttonLeft.set(button.id, left);
      if (left > 0) on.add(button.id);
    }
    const lit = new Set<Solid>();
    for (const cells of this.beamCells) for (const cell of cells) if (cell.hit) lit.add(cell.hit);
    for (const receiver of this.chamber.receivers) {
      kinds.set(receiver.id, 'receiver');
      if (lit.has(receiver.solid)) on.add(receiver.id);
    }
    const was = this.pressed;
    this.pressed = on;
    for (const [id, kind] of kinds) {
      const down = on.has(id);
      if (down === was.has(id)) continue;
      this.events.push({ type: kind, on: down });
      for (const rotor of this.chamber.rotors)
        if (rotor.trigger === id && (down || rotor.returns))
          this.startSwing(rotor, down ? rotor.quarters : -rotor.quarters);
    }
    for (const door of this.chamber.doors) {
      const open = door.opensWith.every((id) => this.isOn(id));
      const there = door.invert ? open : !open;
      for (const solid of door.group.solids) solid.enabled = there;
    }
    const { phaseWith } = this.chamber;
    const b = phaseWith.length > 0 && phaseWith.every((id) => this.isOn(id));
    if (b !== this.phaseB) {
      this.phaseB = b;
      this.applyPhase();
      this.events.push({ type: 'phase', b });
    }
  }

  /**
   * Whether a switch is on; `!id` asks whether it is off, so a door can open while a receiver
   * is dark.
   */
  isOn(id: string) {
    return id.startsWith('!') ? !this.pressed.has(id.slice(1)) : this.pressed.has(id);
  }

  /** Gives the switched-on set of studs its grip and takes it from the other. */
  private applyPhase() {
    for (const solid of this.chamber.world.solids) {
      if (!solid.phase) continue;
      solid.studs = (solid.phase === 'b') === this.phaseB ? (solid.studsOn ?? 0) : 0;
    }
  }

  isBeamOn(index: number) {
    const beam = this.chamber.beams[index];
    return !(beam.offWith.length && beam.offWith.every((id) => this.isOn(id)));
  }

  /** Runs every emitter's beams out to whatever stops them. */
  private updateBeams() {
    const world = this.chamber.world;
    // A cube in hand blocks beams too: hold it up as a shield.
    const held = this.carried();
    if (held) {
      const box = boxOf(held.body);
      held.solid.min = box.min;
      held.solid.max = box.max;
    }
    const ignore = (solid: Solid) => solid === this.playerSolid;
    this.beamCells = this.chamber.beams.map((beam, index) =>
      this.isBeamOn(index) ? castBeam(world, beam, ignore, held?.solid) : [],
    );
  }

  isLaserOn(index: number) {
    const laser = this.chamber.lasers[index];
    return !(laser.offWith.length && laser.offWith.every((id) => this.isOn(id)));
  }

  /** Whether a door (or bridge) stands solid right now. */
  isDoorThere(id: string) {
    const door = this.chamber.doors.find((entry) => entry.id === id);
    return door ? door.group.solids.every((solid) => solid.enabled) : false;
  }

  private updateHazards() {
    const body = boxOf(this.player);
    if (this.beamCells.some((cells) => cells.some((cell) => overlaps(body, cell)))) {
      this.shatter();
      return;
    }
    this.chamber.lasers.forEach((laser, index) => {
      if (!this.isLaserOn(index)) return;
      if (overlaps(boxOf(this.player), laser.box)) this.shatter();
      for (const cube of this.cubes)
        if (!cube.carried && overlaps(boxOf(cube.body), laser.box)) {
          this.events.push({
            type: 'shatter',
            at: boxCenter(boxOf(cube.body)),
            colors: [PALETTE.accent, PALETTE.accent, 15],
          });
          this.resetCube(cube);
        }
    });
  }

  private shatter() {
    const held = this.carried();
    if (held) this.resetCube(held);
    this.events.push({
      type: 'shatter',
      at: boxCenter(boxOf(this.player)),
      colors: [4, 1, 14, 14, 4, 1],
      player: true,
    });
    this.shattered = RESPAWN_SECONDS;
    this.downed = null;
    this.syncPlayerSolid();
  }

  respawn() {
    const { spawn } = this.chamber;
    this.player.pos = [...spawn.pos];
    this.player.up = spawn.up;
    this.player.vel = [0, 0, 0];
    this.player.grounded = false;
    this.player.ground = null;
    this.player.cooldown = 0;
    this.frame.copy(frameQuaternion(spawn.up, spawn.facing));
    this.view.copy(this.frame);
    this.offset.set(0, 0, 0);
    this.viewTurn = null;
    this.yaw = 0;
    this.pitch = 0;
    this.shattered = 0;
    this.downed = { kind: 'rebuild', left: REBUILD_SECONDS, total: REBUILD_SECONDS };
    const held = this.carried();
    if (held) this.resetCube(held);
    this.syncPlayerSolid();
    this.events.push({ type: 'respawn' });
  }

  // Turntables and hinges.

  private startSwing(rotor: RotorSpec, quarters: number) {
    if (this.swing) return;
    const riders: Swing['riders'] = [];
    const owns = (solid: Solid | null) => !!solid && rotor.group.solids.includes(solid);
    if (this.player.grounded && owns(this.player.ground))
      riders.push({ body: this.player, start: [...this.player.pos] });
    for (const cube of this.cubes)
      if (!cube.carried && cube.body.grounded && owns(cube.body.ground))
        riders.push({ body: cube.body, start: [...cube.body.pos], cube });
    this.swing = {
      rotor,
      quarters,
      elapsed: 0,
      riders,
      frameStart: riders.some((rider) => rider.body === this.player) ? this.frame.clone() : null,
    };
    this.events.push({ type: 'rotor' });
  }

  /** How far the swinging rotor has turned, in radians, for drawing it. */
  swingAngle(rotorId: string) {
    const swing = this.swing;
    if (!swing || swing.rotor.id !== rotorId) return 0;
    const t = Math.min(1, swing.elapsed / TURN_SECONDS);
    const eased = t * t * (3 - 2 * t);
    return eased * swing.quarters * (Math.PI / 2);
  }

  private updateSwing(dt: number) {
    const swing = this.swing!;
    swing.elapsed += dt;
    const { rotor } = swing;
    const angle = this.swingAngle(rotor.id);
    const axis = unit((rotor.axis * 2) as Dir);
    const spin = new Quaternion().setFromAxisAngle(axis, angle);
    const pivot = new Vector3(...rotor.pivot);
    for (const rider of swing.riders) {
      const p = new Vector3(...rider.start).sub(pivot).applyQuaternion(spin).add(pivot);
      rider.body.pos = p.toArray() as Vec3;
      rider.body.vel = [0, 0, 0];
    }
    if (swing.frameStart) {
      this.frame.copy(swing.frameStart).premultiply(spin);
      this.view.copy(this.frame);
      this.viewTurn = null;
      this.syncPlayerSolid();
    }
    if (swing.elapsed < TURN_SECONDS) return;
    // Done: turn everything exactly.
    const turn = aboutAxis(rotor.axis, swing.quarters);
    for (const solid of rotor.group.solids) {
      const box = rotateBox(solid, rotor.pivot, turn);
      solid.min = box.min;
      solid.max = box.max;
      solid.studs = rotateStuds(solid.studs, turn);
    }
    this.rotorPieces.set(
      rotor.id,
      (this.rotorPieces.get(rotor.id) ?? []).map((piece) => {
        const box = rotateBox(piece, rotor.pivot, turn);
        return { ...piece, min: box.min, max: box.max, face: turnDir(turn, piece.face) };
      }),
    );
    for (const rider of swing.riders) {
      rider.body.pos = rotateAbout(rider.start, rotor.pivot, turn);
      rider.body.up = turnDir(turn, rider.body.up);
      rider.body.vel = [0, 0, 0];
      rider.body.grounded = false;
      if (rider.cube) {
        const box = boxOf(rider.body);
        rider.cube.solid.min = box.min;
        rider.cube.solid.max = box.max;
      }
    }
    if (swing.frameStart) {
      this.frame.copy(swing.frameStart).premultiply(turnQuaternion(turn));
      snapQuaternion(this.frame);
      this.view.copy(this.frame);
    }
    this.rotorQuarters.set(rotor.id, (this.rotorQuarters.get(rotor.id) ?? 0) + swing.quarters);
    this.swing = null;
    this.revision++;
    this.syncPlayerSolid();
  }

  // The pocket.

  selectSlot(index: number) {
    if (index >= 0 && index < POCKET_KINDS.length) this.slot = index;
  }

  get kind(): PocketKind {
    return POCKET_KINDS[this.slot];
  }

  private updatePocket(controls: Controls) {
    if (controls.cycle) {
      const available = POCKET_KINDS.map((kind, index) => ({ kind, index })).filter(
        ({ kind }) => this.pocket[kind] > 0 || this.placed.some((p) => p.kind === kind),
      );
      if (available.length) {
        const at = Math.max(
          0,
          available.findIndex(({ index }) => index === this.slot),
        );
        const next = (at + Math.sign(controls.cycle) + available.length) % available.length;
        this.slot = available[next].index;
      }
    }
    if (controls.recall && this.placed.length) this.recall();

    const held = this.carried();
    this.ghost = held ? null : this.aim();
    if (held) {
      if (controls.place || controls.grab) this.drop(held);
      return;
    }
    if (controls.grab) {
      const hit = this.aimHit;
      const cube = hit && this.cubes.find((entry) => entry.solid === hit.solid);
      const placed = hit && this.placed.find((entry) => entry.solid === hit.solid);
      if (cube?.follows) {
        // Too heavy to lift: a gravity cube only goes where gravity takes it.
        this.events.push({ type: 'deny' });
      } else if (cube) {
        cube.carried = true;
        cube.solid.enabled = false;
        this.events.push({ type: 'grab' });
      } else if (placed) {
        this.pickUp(placed);
      } else this.events.push({ type: 'deny' });
    }
    if (controls.place) {
      const ghost = this.ghost;
      if (ghost?.valid && this.pocket[ghost.kind] > 0) {
        const solid = this.chamber.world.add(ghost.box.min, ghost.box.max, ghost.studs, 'pocket');
        this.placed.push({ kind: ghost.kind, solid, pieces: ghost.pieces, key: ++this.placeKey });
        this.pocket[ghost.kind]--;
        this.revision++;
        this.events.push({ type: 'place' });
      } else this.events.push({ type: 'deny' });
    }
  }

  private pickUp(placed: PlacedPocket) {
    this.chamber.world.remove(placed.solid);
    this.placed.splice(this.placed.indexOf(placed), 1);
    this.pocket[placed.kind]++;
    this.revision++;
    this.events.push({ type: 'pickup' });
    this.dropRidersOf(placed.solid);
  }

  /** Every pocket brick back in the pocket at once: no puzzle can be left unsolvable. */
  recall() {
    for (const placed of [...this.placed]) {
      this.chamber.world.remove(placed.solid);
      this.pocket[placed.kind]++;
      this.dropRidersOf(placed.solid);
    }
    this.placed.length = 0;
    this.revision++;
    this.events.push({ type: 'recall' });
  }

  private dropRidersOf(solid: Solid) {
    for (const body of [this.player, ...this.cubes.map((cube) => cube.body)])
      if (body.ground === solid) {
        body.grounded = false;
        body.ground = null;
      }
  }

  private drop(cube: Cube) {
    const body = cube.body;
    const box = boxOf(body);
    if (!this.chamber.world.fits(box, (solid) => solid === cube.solid)) {
      this.events.push({ type: 'deny' });
      return;
    }
    cube.carried = false;
    cube.solid.enabled = true;
    cube.solid.min = box.min;
    cube.solid.max = box.max;
    body.vel = [...this.player.vel];
    body.grounded = false;
    body.cooldown = 0;
    cube.view.copy(frameQuaternion(body.up, cube.spawn.facing));
    this.events.push({ type: 'drop' });
  }

  /** What the crosshair is on, and the pocket brick it would place there. */
  private aim(): Ghost | null {
    this.aimHit = null;
    if (this.shattered > 0 || this.downed) return null;
    const forward =
      this.aimDirection?.clone() ?? new Vector3(0, 0, -1).applyQuaternion(this.lookQuaternion());
    const eye = this.eye();
    const origin = this.aimOrigin ?? eye;
    const hit = this.chamber.world.raycast(
      origin.toArray(),
      forward.toArray(),
      PLAYER.reach + origin.distanceTo(eye),
      (solid) => solid === this.playerSolid,
    );
    if (!hit || eye.distanceTo(new Vector3(...hit.point)) > PLAYER.reach + 0.5) return null;
    this.aimHit = hit;
    const kind = this.kind;
    if (this.pocket[kind] <= 0) return null;
    const isStatic =
      hit.solid.owner === 'chamber' ||
      hit.solid.owner === 'pocket' ||
      hit.solid.owner.startsWith('rotor:');
    if (!isStatic || !hasStuds(hit.solid, hit.face)) return null;
    const ghost = pocketGhost(
      kind,
      hit.solid,
      hit.face,
      hit.point,
      this.player.up,
      forward.toArray() as Vec3,
    );
    const blocked =
      !this.chamber.world.fits(ghost.box) ||
      this.chamber.lasers.some(
        (laser, index) => this.isLaserOn(index) && overlaps(laser.box, ghost.box),
      ) ||
      overlaps(ghost.box, this.chamber.exit);
    ghost.valid = !blocked;
    return ghost;
  }
}

/**
 * Where a pocket brick goes on a studded face. A bracket stands out from the face two studs and
 * carries its studs across it, facing the player's up (a step) or, on the floor, facing back at
 * the player (a little wall to walk up). Plates and tiles lie flat on the face, long side away
 * from the player.
 */
export function pocketGhost(
  kind: PocketKind,
  solid: Solid,
  face: Dir,
  point: Vec3,
  up: Dir,
  forward: Vec3,
): Ghost {
  const n = axisOf(face);
  const s = signOf(face);
  const plane = facePlane(solid, face);
  const min: Vec3 = [0, 0, 0];
  const max: Vec3 = [0, 0, 0];
  const span = (axis: number, centre: number, size: number) => {
    const lo = size % 2 === 0 ? Math.round(centre) - size / 2 : Math.floor(centre) - (size - 1) / 2;
    min[axis] = lo;
    max[axis] = lo + size;
  };
  if (kind === 'bracket') {
    const studsFace: Dir =
      axisOf(up) !== n
        ? up
        : nearestDir(
            forward.map((v) => -v),
            n,
          );
    const t = axisOf(studsFace);
    const w = across(n).find((axis) => axis !== t)!;
    min[n] = s > 0 ? plane : plane - 2;
    max[n] = s > 0 ? plane + 2 : plane;
    span(w, point[w], 2);
    // On a narrow stud strip the ledge sits flush with the strip's edge; on a wide face, on
    // the nearest whole stud.
    const narrow = solid.max[t] - solid.min[t] <= 1.21;
    const top = narrow
      ? signOf(studsFace) > 0
        ? solid.max[t]
        : solid.min[t]
      : Math.round(point[t] / 0.4) * 0.4;
    if (signOf(studsFace) > 0) {
      min[t] = top - 0.4;
      max[t] = top;
    } else {
      min[t] = top;
      max[t] = top + 0.4;
    }
    const box = { min, max };
    return {
      kind,
      box,
      pieces: fillPieces(min, max, studsFace, { color: PALETTE.pocket }),
      valid: true,
      studs: bit(studsFace),
    };
  }
  const long = axisOf(nearestDir(forward, n));
  const short = across(n).find((axis) => axis !== long)!;
  min[n] = s > 0 ? plane : plane - 0.4;
  max[n] = s > 0 ? plane + 0.4 : plane;
  span(long, point[long], 4);
  span(short, point[short], 2);
  const smooth = kind === 'tile';
  const box = { min, max };
  return {
    kind,
    box,
    pieces: fillPieces(min, max, face, {
      color: smooth ? PALETTE.smooth : PALETTE.pocket,
      finish: smooth ? 'smooth' : 'studs',
    }),
    valid: true,
    studs: smooth ? 0 : bit(face),
  };
}
