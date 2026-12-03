import { across, axisOf, dirOf, dot, length, opposite, signOf, vectorOf } from './dirs.ts';
import type { Axis, Dir, Vec3 } from './dirs.ts';
import { turnBetween, turnVector } from './turns.ts';
import type { Turn } from './turns.ts';
import { SMOOTH_GRIP, STUD_GRIP, facePlane, gapAlong, hasStuds, overlapAcross } from './world.ts';
import type { Box, Solid, World } from './world.ts';

/**
 * Anything that falls in a chamber: the minifigure and the weighted cubes. Each falls along its
 * own local up (`up`), which is always one of the six axis directions; standing on a studded face
 * sets it to that face's outward direction.
 */
export interface Body {
  /** The middle of the feet (the bottom face of the box, as gravity sees it). */
  pos: Vec3;
  up: Dir;
  vel: Vec3;
  grounded: boolean;
  ground: Solid | null;
  halfWidth: number;
  height: number;
  /** Seconds before gravity may change again, so a turn never flickers back. */
  cooldown: number;
  /** How hard it steers and stops on the ground: a cube (which only slides) has little. */
  traction: number;
  /** Keeps the gravity it is given: never turns onto a face or lets go on its own. */
  locked?: boolean;
}

export const PHYSICS = Object.freeze({
  gravity: 20,
  /** Clears two bricks and a bit: 2.6 studs. */
  jumpSpeed: 10.2,
  terminal: 40,
  groundAccel: 60,
  airAccel: 10,
  /** How far out from a studded face an airborne body is caught, in studs. */
  captureRange: 1.5,
  /** Moving within 45° of straight at the face. */
  captureCos: Math.cos(Math.PI / 4),
  /** A lip a body walks up without jumping: a plate and a bit. */
  step: 0.45,
  cooldown: 0.25,
  substep: 0.2,
});

export interface StepInput {
  /** Wanted velocity across the body's up, in world space. */
  move: Vec3;
  jump: boolean;
}

export interface GravityTurn {
  from: Dir;
  to: Dir;
  turn: Turn;
  kind: 'corner' | 'edge' | 'capture' | 'release';
}

export interface StepResult {
  turned: GravityTurn | null;
  /** Speed into the ground on landing, or 0. */
  landed: number;
  jumped: boolean;
  /** Blocked across its up by a solid it pushed into. */
  blocked: { solid: Solid; dir: Dir }[];
}

const EPS = 1e-4;

export function bodyBox(pos: readonly number[], up: Dir, halfWidth: number, height: number): Box {
  const axis = axisOf(up);
  const min: Vec3 = [pos[0] - halfWidth, pos[1] - halfWidth, pos[2] - halfWidth];
  const max: Vec3 = [pos[0] + halfWidth, pos[1] + halfWidth, pos[2] + halfWidth];
  if (signOf(up) > 0) {
    min[axis] = pos[axis];
    max[axis] = pos[axis] + height;
  } else {
    min[axis] = pos[axis] - height;
    max[axis] = pos[axis];
  }
  return { min, max };
}

export const boxOf = (body: Body) => bodyBox(body.pos, body.up, body.halfWidth, body.height);

export function boxCenter(box: Box): Vec3 {
  return [
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2,
  ];
}

/** The grip of the face a body stands on: full on studs, a tenth on a smooth face. */
export function gripOf(body: Body) {
  if (!body.grounded || !body.ground) return 0;
  return hasStuds(body.ground, body.up) ? STUD_GRIP : SMOOTH_GRIP;
}

export function createBody(pos: Vec3, up: Dir, halfWidth: number, height: number): Body {
  return {
    pos: [...pos],
    up,
    vel: [0, 0, 0],
    grounded: false,
    ground: null,
    halfWidth,
    height,
    cooldown: 0,
    traction: 1,
  };
}

/**
 * Moves a body one frame: steers across its up, jumps, falls, collides box by box, then lets
 * gravity follow the surfaces (walking into a studded wall, wrapping over a studded edge, or
 * being caught in the air by a studded face it is heading for).
 */
export function stepBody(
  body: Body,
  world: World,
  input: StepInput,
  dt: number,
  ignore?: (solid: Solid) => boolean,
): StepResult {
  const result: StepResult = { turned: null, landed: 0, jumped: false, blocked: [] };
  body.cooldown = Math.max(0, body.cooldown - dt);
  const axis = axisOf(body.up);
  const sign = signOf(body.up);
  const wasGrounded = body.grounded;
  const previousGround = body.ground;

  // Steer across the up axis, with the grip of whatever is underfoot.
  const grip = gripOf(body);
  const accel = body.grounded ? PHYSICS.groundAccel * grip * body.traction : PHYSICS.airAccel;
  const tangent: Vec3 = [...body.vel];
  tangent[axis] = 0;
  const wanted: Vec3 = [...input.move];
  wanted[axis] = 0;
  const change: Vec3 = [wanted[0] - tangent[0], wanted[1] - tangent[1], wanted[2] - tangent[2]];
  const size = length(change);
  const most = accel * dt;
  if (size > most) for (let i = 0; i < 3; i++) change[i] *= most / size;
  let along = body.vel[axis] * sign;
  if (body.grounded && input.jump) {
    along = PHYSICS.jumpSpeed;
    body.grounded = false;
    result.jumped = true;
  }
  along = Math.max(-PHYSICS.terminal, along - PHYSICS.gravity * dt);
  for (let i = 0; i < 3; i++) body.vel[i] = tangent[i] + change[i];
  body.vel[axis] = along * sign;
  const velocityBefore: Vec3 = [...body.vel];

  // Sweep one axis at a time, the up axis last so walls are met before the ground.
  const order: Axis[] = [...across(axis), axis];
  const distance = Math.max(...body.vel.map((v) => Math.abs(v * dt)));
  const steps = Math.max(1, Math.ceil(distance / PHYSICS.substep));
  let groundHit: Solid | null = null;
  for (let step = 0; step < steps; step++) {
    for (const moveAxis of order) {
      const delta = (body.vel[moveAxis] * dt) / steps;
      if (delta === 0) continue;
      const hit = moveAlong(body, world, moveAxis, delta, ignore);
      if (!hit) continue;
      const dir = dirOf(moveAxis, delta);
      if (moveAxis === axis) {
        if (dir === opposite(body.up)) groundHit = hit;
        body.vel[moveAxis] = 0;
        continue;
      }
      // Up a lip a plate high without jumping, when walking.
      if (wasGrounded && tryStep(body, world, moveAxis, delta, ignore)) continue;
      result.blocked.push({ solid: hit, dir });
      body.vel[moveAxis] = 0;
    }
  }

  if (groundHit) {
    body.grounded = true;
    body.ground = groundHit;
    if (!wasGrounded) result.landed = Math.max(0, -along);
  } else if (body.vel[axis] * sign <= EPS) {
    const below = groundBelow(body, world, 0.05, ignore);
    body.grounded = below !== null;
    body.ground = below;
  } else {
    body.grounded = false;
    body.ground = null;
  }

  // Only studs hold a body sideways or upside down: on a smooth face anywhere but a floor,
  // gravity lets go and falls back to the world's down.
  if (body.locked) return result;
  if (body.grounded && body.ground && body.up !== WORLD_UP && !hasStuds(body.ground, body.up)) {
    const released = releaseTurn(body, world, ignore);
    if (released) {
      body.cooldown = PHYSICS.cooldown;
      result.turned = released;
      return result;
    }
  }

  if (body.cooldown > 0) return result;
  const turned =
    cornerTurn(body, world, input, result.blocked, velocityBefore, wasGrounded, ignore) ??
    (wasGrounded && !body.grounded && !result.jumped
      ? edgeTurn(body, world, previousGround, ignore)
      : null) ??
    (!body.grounded ? captureTurn(body, world, input.move, ignore) : null);
  if (turned) {
    body.cooldown = PHYSICS.cooldown;
    result.turned = turned;
  }
  return result;
}

/** The world's own up: what gravity falls back to when nothing holds a body. */
export const WORLD_UP: Dir = 2;

/**
 * Lets go of a body standing sideways or upside down on a smooth face: it stands up the
 * world's way round where it is (about its middle, nudged along to the nearest place it fits)
 * and falls.
 */
function releaseTurn(
  body: Body,
  world: World,
  ignore?: (solid: Solid) => boolean,
): GravityTurn | null {
  const centre = boxCenter(boxOf(body));
  for (const shift of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4]) {
    const pos: Vec3 = [centre[0], centre[1] - body.height / 2 + shift, centre[2]];
    if (!world.fits(bodyBox(pos, WORLD_UP, body.halfWidth, body.height), ignore)) continue;
    const from = body.up;
    const pivot = across(axisOf(from)).find((axis) => axis !== 1) ?? 0;
    const turn = turnBetween(from, WORLD_UP, axisOf(from) === 1 ? 0 : (pivot as Axis));
    body.up = WORLD_UP;
    body.pos = pos;
    body.grounded = false;
    body.ground = null;
    return { from, to: WORLD_UP, turn, kind: 'release' };
  }
  return null;
}

/** Moves along one axis, stopping flush against the first solid in the way. */
function moveAlong(
  body: Body,
  world: World,
  axis: Axis,
  delta: number,
  ignore?: (solid: Solid) => boolean,
): Solid | null {
  body.pos[axis] += delta;
  const box = boxOf(body);
  const hits = world.overlapping(box, ignore);
  if (!hits.length) return null;
  let nearest = hits[0];
  if (delta > 0) {
    let limit = Infinity;
    for (const solid of hits)
      if (solid.min[axis] < limit) {
        limit = solid.min[axis];
        nearest = solid;
      }
    body.pos[axis] -= box.max[axis] - limit + EPS;
  } else {
    let limit = -Infinity;
    for (const solid of hits)
      if (solid.max[axis] > limit) {
        limit = solid.max[axis];
        nearest = solid;
      }
    body.pos[axis] += limit - box.min[axis] + EPS;
  }
  return nearest;
}

function tryStep(
  body: Body,
  world: World,
  axis: Axis,
  delta: number,
  ignore?: (solid: Solid) => boolean,
) {
  const upAxis = axisOf(body.up);
  const lifted: Vec3 = [...body.pos];
  lifted[upAxis] += PHYSICS.step * signOf(body.up);
  if (!world.fits(bodyBox(lifted, body.up, body.halfWidth, body.height), ignore)) return false;
  // `moveAlong` left the body flush against the lip; step up and over by the push it was given.
  lifted[axis] += delta + Math.sign(delta) * 0.02;
  if (!world.fits(bodyBox(lifted, body.up, body.halfWidth, body.height), ignore)) return false;
  body.pos = lifted;
  return true;
}

/** The solid a body would stand on within `reach` below its feet, the widest contact first. */
export function groundBelow(
  body: Body,
  world: World,
  reach: number,
  ignore?: (solid: Solid) => boolean,
): Solid | null {
  const axis = axisOf(body.up);
  const probe = boxOf(body);
  if (signOf(body.up) > 0) {
    probe.max[axis] = probe.min[axis];
    probe.min[axis] -= reach;
  } else {
    probe.min[axis] = probe.max[axis];
    probe.max[axis] += reach;
  }
  let best: Solid | null = null;
  let bestArea = 0;
  for (const solid of world.overlapping(probe, ignore, 0)) {
    const [a, b] = across(axis);
    const area =
      (Math.min(probe.max[a], solid.max[a]) - Math.max(probe.min[a], solid.min[a])) *
      (Math.min(probe.max[b], solid.max[b]) - Math.max(probe.min[b], solid.min[b]));
    if (area > bestArea) {
      bestArea = area;
      best = solid;
    }
  }
  return best;
}

function applyTurn(body: Body, to: Dir, pos: Vec3, kind: GravityTurn['kind'], pivot?: Axis) {
  const from = body.up;
  const turn = turnBetween(from, to, pivot);
  if (kind !== 'capture') {
    // A walk round a corner carries on as a walk along the new ground, and nothing carries on
    // into or out of it. Caught in the air, the body keeps flying the way it was.
    body.vel = turnVector(turn, body.vel);
    body.vel[axisOf(to)] = 0;
  }
  body.up = to;
  body.pos = pos;
  body.grounded = kind !== 'capture';
  return { from, to, turn, kind } satisfies GravityTurn;
}

/** Whether a face is big enough to stand on: a stud strip is not, a 2 × 2 ledge is. */
function roomyFace(solid: Solid, face: Dir, body: Body) {
  const [a, b] = across(axisOf(face));
  const need = body.halfWidth * 2 - 0.01;
  return solid.max[a] - solid.min[a] >= need && solid.max[b] - solid.min[b] >= need;
}

function clampCentre(value: number, min: number, max: number, half: number) {
  if (max - min <= half * 2) return (min + max) / 2;
  return Math.min(Math.max(value, min + half), max - half);
}

/**
 * Walking into a studded wall (a concave corner): the wall becomes the floor. The body pivots on
 * the seam, its feet on the wall and its back to the old floor, and what was forward becomes up
 * the wall.
 */
function cornerTurn(
  body: Body,
  world: World,
  input: StepInput,
  blocked: StepResult['blocked'],
  velocity: Vec3,
  wasGrounded: boolean,
  ignore?: (solid: Solid) => boolean,
): GravityTurn | null {
  if (!wasGrounded && !body.grounded) return null;
  const pushing = length(input.move);
  if (pushing < 0.1) return null;
  const upAxis = axisOf(body.up);
  const sign = signOf(body.up);
  for (const { solid, dir } of blocked) {
    const face = opposite(dir);
    if (!hasStuds(solid, face) || !roomyFace(solid, face, body)) continue;
    // The studs must come down to the feet: a studded band overhead is caught by jumping.
    const floor0 = body.pos[upAxis];
    const reach = sign > 0 ? solid.min[upAxis] - floor0 : floor0 - solid.max[upAxis];
    if (reach > PHYSICS.step) continue;
    if (dot(input.move, vectorOf(dir)) < pushing * 0.5) continue;
    const pos: Vec3 = [...body.pos];
    pos[axisOf(dir)] = facePlane(solid, face);
    const floor = body.pos[upAxis];
    pos[upAxis] = clampCentre(
      floor + sign * body.halfWidth,
      solid.min[upAxis],
      solid.max[upAxis],
      body.halfWidth,
    );
    let box = bodyBox(pos, face, body.halfWidth, body.height);
    if (!world.fits(box, ignore)) {
      // Pulled in onto a small face (a plate in the floor) it can land in what it walked down,
      // a cube resting near the plate's edge: try it where it is, against the plate's edge.
      pos[upAxis] = floor + sign * body.halfWidth;
      box = bodyBox(pos, face, body.halfWidth, body.height);
      if (!world.fits(box, ignore)) continue;
    }
    // The new box must lie against the wall it turns onto.
    if (!overlapAcross(box, solid, axisOf(face))) continue;
    // Carry the walk into the wall on as a walk up it.
    body.vel = velocity;
    body.vel[upAxis] = 0;
    return applyTurn(body, face, pos, 'corner');
  }
  return null;
}

/**
 * Walking off a studded edge (a convex corner): the body wraps over it onto the face beyond,
 * pulled in to the seam so it never steps off into the air.
 */
function edgeTurn(
  body: Body,
  world: World,
  ground: Solid | null,
  ignore?: (solid: Solid) => boolean,
): GravityTurn | null {
  if (!ground) return null;
  const upAxis = axisOf(body.up);
  const sign = signOf(body.up);
  const box = boxOf(body);
  // Which way it went off: the side it now lies wholly past.
  let out: Dir | null = null;
  let most = 0;
  for (const axis of across(upAxis)) {
    const past = box.min[axis] - ground.max[axis];
    const before = ground.min[axis] - box.max[axis];
    if (past > most) {
      most = past;
      out = dirOf(axis, 1);
    }
    if (before > most) {
      most = before;
      out = dirOf(axis, -1);
    }
  }
  if (out === null || most > 1.2) return null;
  const outAxis = axisOf(out);
  const top = facePlane(ground, body.up);
  const pos: Vec3 = [...body.pos];
  pos[upAxis] = top - sign * body.halfWidth;
  pos[outAxis] = facePlane(ground, out);
  // The face to wrap onto: studded, facing out, flush with the edge to within a plate or so, and
  // reaching up to the edge.
  let best: Solid | null = null;
  let bestGap = Infinity;
  const tentative = bodyBox(pos, out, body.halfWidth, body.height);
  for (const solid of world.solids) {
    if (!solid.enabled || ignore?.(solid) || !hasStuds(solid, out)) continue;
    const plane = facePlane(solid, out);
    const gap = (pos[outAxis] - plane) * signOf(out);
    if (gap < -0.65 || gap > 0.65) continue;
    if (!overlapAcross(tentative, solid, outAxis, 0.05)) continue;
    if (Math.abs(gap) < bestGap) {
      bestGap = Math.abs(gap);
      best = solid;
    }
  }
  if (!best) return null;
  pos[outAxis] = facePlane(best, out);
  if (!world.fits(bodyBox(pos, out, body.halfWidth, body.height), ignore)) return null;
  return applyTurn(body, out, pos, 'edge');
}

/**
 * In the air near a studded face it is heading for (within 45° of straight at it): gravity
 * swings round to land it there.
 */
function captureTurn(
  body: Body,
  world: World,
  move: Vec3,
  ignore?: (solid: Solid) => boolean,
): GravityTurn | null {
  // Where it is heading: its flight, and half again of where the player steers it.
  const heading: Vec3 = [
    body.vel[0] + move[0] * 0.5,
    body.vel[1] + move[1] * 0.5,
    body.vel[2] + move[2] * 0.5,
  ];
  const speed = length(heading);
  if (speed < 1) return null;
  const box = boxOf(body);
  let best: { solid: Solid; face: Dir; gap: number } | null = null;
  for (const solid of world.solids) {
    if (!solid.enabled || ignore?.(solid) || !solid.studs) continue;
    for (let face = 0 as Dir; face < 6; face = (face + 1) as Dir) {
      if (face === body.up || !hasStuds(solid, face) || !roomyFace(solid, face, body)) continue;
      const gap = gapAlong(solid, box, face);
      if (gap < -0.02 || gap > PHYSICS.captureRange) continue;
      if (!overlapAcross(box, solid, axisOf(face), 0.05)) continue;
      const toward = -dot(heading, vectorOf(face)) / speed;
      if (toward < PHYSICS.captureCos) continue;
      if (!best || gap < best.gap) best = { solid, face, gap };
    }
  }
  if (!best) return null;
  const { solid, face } = best;
  const axis = axisOf(face);
  const centre = boxCenter(box);
  const pos: Vec3 = [...centre];
  const plane = facePlane(solid, face);
  pos[axis] =
    signOf(face) > 0
      ? Math.max(plane, centre[axis] - body.height / 2)
      : Math.min(plane, centre[axis] + body.height / 2);
  if (!world.fits(bodyBox(pos, face, body.halfWidth, body.height), ignore)) return null;
  // A flip end over end turns about the axis across the face the body is facing.
  const pivot = across(axis).find((a) => a !== axisOf(body.up));
  return applyTurn(body, face, pos, 'capture', pivot);
}
