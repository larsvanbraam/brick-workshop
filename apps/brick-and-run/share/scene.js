import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createExampleAssembly } from '@brick-workshop/engine';
import { SPECIES } from '@brick-workshop/game/animals.ts';
import { assembleAnimal } from '@brick-workshop/npc/animal';
import { LDrawBatch } from '@brick-workshop/render/ldraw-batches';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { MODELS } from '@brick-workshop/vehicles/models';
import { buildVehicle } from '../../../packages/brick-vehicles/src/vehicle-model.ts';
import { assembleMinifig } from '@brick-workshop/walk/minifig';

/**
 * Takes pictures of things made of bricks, by themselves on nothing at all: whatever goes behind them is
 * drawn afterwards (see `card.js`). Runs in the page.
 */

const rad = (degrees) => (degrees * Math.PI) / 180;

const SUBJECTS = {
  /** Someone, in LDraw colours and parts, with the turns of their limbs in degrees. */
  async figure({ outfit, pose = {} }) {
    const models = await loadLDrawModels(MINIFIG_PARTS);
    const rig = assembleMinifig(models, outfit);
    const { arms = [0, 0], legs = [0, 0], head = 0 } = pose;
    rig.leftArm.rotation.x = -rad(arms[0]);
    rig.rightArm.rotation.x = -rad(arms[1]);
    rig.leftLeg.rotation.x = -rad(legs[0]);
    rig.rightLeg.rotation.x = -rad(legs[1]);
    rig.head.rotation.y = rad(head);
    return rig.root;
  },
  async animal({ kind }) {
    const { parts, gait } = SPECIES[kind];
    return assembleAnimal(await loadLDrawModels(parts.map(({ part }) => part)), parts, gait).root;
  },
  async vehicle({ kind, outfit }) {
    const model = MODELS[kind];
    const pieces = [...model.body, ...(model.beacons ?? []), ...model.moving.flatMap((each) => each.parts)]; // prettier-ignore
    const models = await loadLDrawModels([...MINIFIG_PARTS, ...pieces.map(({ part }) => part)]);
    const rig = buildVehicle(model, models, outfit);
    if (rig.occupant && outfit) rig.occupant.body.visible = true;
    return rig.root;
  },
  /** An example build, or the pieces listed. */
  async build({ example, pieces }) {
    const { bricks, buildArea = 32 } = example
      ? createExampleAssembly(example)
      : { bricks: pieces.map((piece, index) => ({ id: `piece-${index}`, y: 0, rotation: 0, ...piece })) }; // prettier-ignore
    const models = await loadLDrawModels(bricks.map(({ partId }) => partId));
    const batch = new LDrawBatch();
    batch.update(
      bricks.map((brick) => ({ brick, model: models[brick.partId] })),
      buildArea,
    );
    return batch.object;
  },
};

let studio;
function open() {
  if (studio) return studio;
  const gl = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = SRGBColorSpace;
  gl.shadowMap.enabled = true;
  const room = new PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  return (studio = { gl, room });
}

/**
 * A picture of `subject`, `size` pixels: `from` is where the camera stands about the middle of it, as
 * [degrees round it, degrees up, how much of the picture's height it fills]. `key` and `rim` are the colours
 * of the light from the front and the two from behind.
 */
export async function photograph({
  subject,
  size: [width, height],
  from: [round, up, fills],
  aim = [0, 0],
  fov = 28,
  roll = 0,
  key = '#fff1dc',
  rim = ['#ff4fa0', '#4fd8ff'],
  bright = 1,
}) {
  const { gl, room } = open();
  const scene = new Scene();
  scene.environment = room;
  scene.environmentIntensity = 0.32 * bright;
  const object = await SUBJECTS[subject.type](subject);
  object.visible = true;
  object.traverse((each) => {
    if (each.isMesh) each.castShadow = each.receiveShadow = true;
  });
  const model = new Group();
  model.add(object);
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model);
  const middle = box.getCenter(new Vector3());
  const tall = box.getSize(new Vector3()).length() / 2;
  const camera = new PerspectiveCamera(fov, width / height, 0.1, tall * 60);
  const away = tall / Math.sin(rad(fov / 2)) / fills;
  const [a, e] = [rad(round), rad(up)];
  // Its front faces -z.
  const way = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  camera.position.copy(middle).addScaledVector(way, away);
  camera.lookAt(middle);
  camera.rotateZ(rad(roll));
  camera.setViewOffset(width, height, aim[0] * width, aim[1] * height, width, height);

  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const above = new Vector3(0, 1, 0);
  const shine = (color, strength, ...at) => {
    const light = new DirectionalLight(color, strength * bright);
    const [r, u, f] = at;
    light.position.copy(middle).addScaledVector(right, r * tall * 2).addScaledVector(above, u * tall * 2).addScaledVector(way, f * tall * 2); // prettier-ignore
    light.target.position.copy(middle);
    scene.add(light, light.target);
    return light;
  };
  const sun = shine(key, 2.6, -0.7, 1.1, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = tall * 0.004;
  Object.assign(sun.shadow.camera, { left: -tall, right: tall, top: tall, bottom: -tall, near: 0.1, far: tall * 8 }); // prettier-ignore
  shine(rim[0], 3.4, 1.4, 0.4, -0.9);
  shine(rim[1], 2.6, -1.5, 0.2, -0.8);
  scene.add(new AmbientLight('#ffffff', 0.35 * bright));

  gl.setPixelRatio(1);
  gl.setSize(width, height, false);
  gl.setClearColor(0, 0);
  // The batches cull by what they saw last.
  gl.render(scene, camera);
  gl.render(scene, camera);
  return gl.domElement.toDataURL('image/png');
}
