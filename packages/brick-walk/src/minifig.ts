import { Box3, Group, Matrix4, Vector3 } from 'three';
import type { Object3D } from 'three';
import { coloredLDrawModel } from '@brick-workshop/render/ldraw';
import { printOn } from './minifig-paint.ts';
import type { Paint } from './minifig-paint.ts';
import { LDRAW_SCALE } from '@brick-workshop/render/scene-frame';

/**
 * A minifigure built from its LDraw parts, with the limbs on pivots so it can walk, and the
 * outfit it wears. The walker and the people of Brick World share it.
 */

/** A piece of something held in the hand. */
export interface HeldPart {
  part: string;
  color: number;
  /**
   * Where it sits, in LDraw units about the grip, with the thing held upright and pointing ahead:
   * up is -y and the front is -z, as LDraw's own tools and swords have it. `turn` is an LDraw matrix.
   */
  at: readonly [number, number, number];
  turn: readonly [number, number, number, number, number, number, number, number, number];
}

/** What a minifigure wears, as LDraw colour codes and part IDs. */
export interface MinifigOutfit {
  /** The head's part: its print is the face. */
  head: string;
  skin: number;
  torso: number;
  /** A printed torso's part, in place of the plain one: a uniform or stripes. */
  torsoPart?: string;
  arms: number;
  hips: number;
  legs: number;
  /** Hair or a hat, worn on the head. */
  headgear?: { part: string; color: number };
  /** A breastplate, worn over the torso. */
  armor?: { part: string; color: number };
  /** Whatever else it has on: a beard on the head, a cape on the shoulders. */
  extras?: readonly { part: string; color: number; on: 'head' | 'torso' }[];
  /** Printed on it, over the colours above. */
  paint?: { head?: Paint; torso?: Paint; arms?: Paint; legs?: Paint };
  /** What it holds in its right hand. */
  held?: readonly HeldPart[];
}

/** Yellow skin, a red shirt and blue trousers: the walker's own figure. */
export const CLASSIC_OUTFIT: MinifigOutfit = Object.freeze({
  head: '3626cp01',
  skin: 14,
  torso: 4,
  arms: 4,
  hips: 1,
  legs: 1,
});

export interface MinifigRig {
  /** Which way a positive turn about x swings a limb: 1 forward, -1 back. */
  forward: number;
  root: Group | null;
  leftLeg: Group | null;
  rightLeg: Group | null;
  leftArm: Group | null;
  rightArm: Group | null;
  /** The head, which turns to look round; absent on the stand-in figure. */
  head?: Group | null;
  /** What is on the head, if anything. */
  hat?: Object3D | null;
}

/** An LDraw transform line's position and matrix (`x y z a b c d e f g h i`). */
function ldrawMatrix(values: readonly number[]) {
  const [x, y, z, a, b, c, d, e, f, g, h, i] = values;
  return new Matrix4().set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}

function placed(object: Object3D, matrix: Matrix4) {
  matrix.decompose(object.position, object.quaternion, object.scale);
  return object;
}

/** Where the parts sit in a standard LDraw minifigure, torso at the origin. */
const RIGHT_ARM = ldrawMatrix([-15.552, 9, 0, 0.985, -0.17, 0, 0.17, 0.985, 0, 0, 0, 1]);
const LEFT_ARM = ldrawMatrix([15.552, 9, 0, 0.985, 0.17, 0, -0.17, 0.985, 0, 0, 0, 1]);
const RIGHT_HAND = ldrawMatrix([
  -23.69, 26.774, -9.898, 0.985, -0.12, 0.12, 0.17, 0.696, -0.696, 0, 0.707, 0.707,
]);
const LEFT_HAND = ldrawMatrix([
  23.69, 26.774, -9.898, 0.985, 0.12, -0.12, -0.17, 0.696, -0.696, 0, 0.707, 0.707,
]);

/**
 * From something held upright and pointing ahead to the hand of an arm hanging down: with the arm
 * raised straight ahead, it is upright and points ahead again.
 */
const IN_HAND = ldrawMatrix([-9.3, 25, -15, 1, 0, 0, 0, 0, -1, 0, 1, 0]);

/** Something held, from its parts, about its grip in LDraw's frame. Parts not loaded are left out. */
export function buildHeld(models: Record<string, Group>, held: readonly HeldPart[]) {
  const item = new Group();
  for (const { part, color, at, turn } of held)
    if (models[part])
      item.add(placed(coloredLDrawModel(models[part], color), ldrawMatrix([...at, ...turn])));
  return item;
}

/**
 * A part without its black outlines: on a brick they mark where it ends, on a face or a hand they are
 * scribbles.
 */
function withoutLines(object: Group) {
  const lines: Object3D[] = [];
  object.traverse((each) => {
    if ('isLine' in each) lines.push(each);
  });
  for (const line of lines) line.removeFromParent();
  return object;
}

/**
 * The minifigure in LDraw space and units: the top of its torso at the origin, y pointing down and
 * its face toward -z, as a seated driver needs it. Each leg turns about its hip, each arm about
 * its shoulder carrying its hand along, and the head on the neck; turning a limb about x by a
 * negative angle swings it forward. It has no outlines, but for what it holds. A head or headgear part missing from `models` falls back to
 * the plain head and no headgear.
 */
export function buildMinifig(
  models: Record<string, Group>,
  outfit: MinifigOutfit = CLASSIC_OUTFIT,
) {
  const part = (id: string, color: number) => withoutLines(coloredLDrawModel(models[id], color));
  const { paint } = outfit;
  const printed = (object: Group, print?: Paint, how?: Parameters<typeof printOn>[2]) =>
    print ? printOn(object, print, how) : object;
  const body = new Group();
  const torso = part(models[outfit.torsoPart ?? ''] ? outfit.torsoPart! : '973', outfit.torso);
  body.add(printed(torso, paint?.torso, { from: 0 }));
  const { armor } = outfit;
  if (armor && models[armor.part]) body.add(part(armor.part, armor.color));
  // The head turns on the neck and carries its hair or hat along.
  const neck = new Group();
  neck.position.set(0, -24, 0);
  const face = part(models[outfit.head] ? outfit.head : CLASSIC_OUTFIT.head, outfit.skin);
  neck.add(printed(face, paint?.head, { round: true }));
  for (const { part: id, color, on } of outfit.extras ?? [])
    if (models[id]) (on === 'head' ? neck : body).add(part(id, color));
  const { headgear } = outfit;
  const hat = headgear && models[headgear.part] ? part(headgear.part, headgear.color) : null;
  if (hat) neck.add(hat);
  body.add(neck);
  body.add(placed(part('3815', outfit.hips), new Matrix4().makeTranslation(0, 32, 0)));
  const leg = (id: string) => {
    const pivot = new Group();
    pivot.position.set(0, 44, 0);
    pivot.add(printed(part(id, outfit.legs), paint?.legs));
    body.add(pivot);
    return pivot;
  };
  const arm = (id: string, armMatrix: Matrix4, handMatrix: Matrix4) => {
    const shoulder = new Vector3().setFromMatrixPosition(armMatrix);
    const pivot = new Group();
    pivot.position.copy(shoulder);
    const toShoulder = new Matrix4().makeTranslation(-shoulder.x, -shoulder.y, -shoulder.z);
    const sleeve = printed(part(id, outfit.arms), paint?.arms);
    pivot.add(placed(sleeve, toShoulder.clone().multiply(armMatrix)));
    pivot.add(placed(part('3820', outfit.skin), toShoulder.multiply(handMatrix)));
    body.add(pivot);
    return pivot;
  };
  const rightArm = arm('3818', RIGHT_ARM, RIGHT_HAND);
  if (outfit.held) {
    const item = buildHeld(models, outfit.held);
    item.applyMatrix4(IN_HAND);
    rightArm.add(item);
  }
  return {
    body,
    head: neck,
    hat,
    rightLeg: leg('3816'),
    leftLeg: leg('3817'),
    rightArm,
    leftArm: arm('3819', LEFT_ARM, LEFT_HAND),
  };
}

/**
 * The minifigure in the scene, feet at the origin and facing -z, with legs swinging from the
 * hips, arms from the shoulders and the head turning on the neck.
 */
export function assembleMinifig(
  models: Record<string, Group>,
  outfit: MinifigOutfit = CLASSIC_OUTFIT,
): MinifigRig & { root: Group } {
  const { body, ...rig } = buildMinifig(models, outfit);
  // LDraw's y points down and its front faces -z; the scene stands it upright (see LDRAW_SCALE),
  // which turns its front to +z, so it is turned round to face the way the walker looks.
  body.scale.set(...LDRAW_SCALE);
  body.rotation.y = Math.PI;
  // By its legs alone: something long in its hand may hang lower than its feet.
  body.updateMatrixWorld(true);
  const feet = new Box3().setFromObject(rig.leftLeg).min.y;
  body.position.y = -feet;
  const root = new Group();
  root.visible = false;
  root.add(body);
  root.traverse((object) => {
    object.castShadow = false;
  });
  // LDraw's limbs hang down its +y and face -z, so a positive turn swings them back.
  return { forward: -1, root, ...rig };
}

/** How a minifigure moves this frame, for `poseMinifig`. */
export interface MinifigMotion {
  /** How far along its stride it is: the legs swing with its sine. */
  stride: number;
  /** How far it moved this frame, in studs: the swing grows with it. */
  moved: number;
  grounded: boolean;
  flying?: boolean;
  /** Seconds since the scene began, for idle sways. */
  time: number;
  /** Raises the right arm and waves it. */
  waving?: boolean;
  /** Turns the head, in radians, positive to the figure's left. */
  look?: number;
}

/** Swings the legs and arms for walking, flying, falling or waving. */
export function poseMinifig(rig: MinifigRig, motion: MinifigMotion) {
  // Angles swing a limb forward when positive; the rig says which way that turns it.
  const pose = (limb: Group | null, angle: number, out = 0) =>
    limb?.rotation.set(angle * rig.forward, 0, out);
  const { stride, moved, time } = motion;
  if (motion.flying) {
    // Upright, limbs swinging as if walking on air, and a slow sway while hovering.
    const swing = Math.sin(stride) * Math.min(0.5, moved * 18);
    const sway = Math.sin(time * 1.6) * 0.06;
    pose(rig.leftLeg, swing);
    pose(rig.rightLeg, -swing);
    pose(rig.leftArm, -swing * 0.8 + sway);
    pose(rig.rightArm, swing * 0.8 - sway);
  } else {
    const swing = Math.sin(stride) * Math.min(0.7, moved * 25);
    const air = motion.grounded ? 0 : 0.5;
    pose(rig.leftLeg, swing + air);
    pose(rig.rightLeg, -swing - air * 0.4);
    pose(rig.leftArm, -swing * 0.8 + air);
    if (motion.waving)
      // Up past the shoulder, rocking side to side; LDraw's arms turn about z the other way.
      pose(rig.rightArm, 2.6, Math.sin(time * 9) * 0.35 * rig.forward);
    else pose(rig.rightArm, swing * 0.8 + air);
  }
  rig.head?.rotation.set(0, (motion.look ?? 0) * -rig.forward, 0);
}
