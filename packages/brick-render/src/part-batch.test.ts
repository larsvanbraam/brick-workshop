import { describe, expect, it } from 'vite-plus/test';
import {
  BatchedMesh,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from 'three';
import { atRest } from './at-rest';
import { commonMesh } from './part-mesh';

const box = (color: number) => () =>
  new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color }));

/** Somebody of two parts, one on a limb of its own. */
function somebody(x: number) {
  const root = new Group();
  root.position.x = x;
  const limb = new Group();
  limb.position.y = 2;
  const hand = commonMesh('hand', box(0xffff00));
  limb.add(hand);
  root.add(commonMesh('body', box(0xff0000)), limb);
  return { root, limb, hand };
}

function setting() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.z = 20;
  camera.updateMatrixWorld();
  /** Where the parts drawn stand, by one coordinate of theirs. */
  const drawn = (of: 'x' | 'y', shadow = false) => {
    scene.updateMatrixWorld();
    const mesh = scene.children.find((each) => each instanceof BatchedMesh)!;
    const nothing = null as never;
    if (shadow) mesh.onBeforeShadow(nothing, nothing, camera, camera, nothing, nothing, nothing);
    else mesh.onBeforeRender(nothing, nothing, camera, nothing, nothing, nothing);
    const inside = mesh as unknown as {
      _multiDrawCount: number;
      _multiDrawCounts: Int32Array;
      _indirectTexture: { image: { data: Uint32Array } };
      _matricesTexture: { image: { data: Float32Array } };
    };
    const all = Array.from({ length: inside._multiDrawCount }, (_, i) => i);
    const seen = all.filter((i) => inside._multiDrawCounts[i]);
    const at = seen.map((i) => {
      const place = inside._indirectTexture.image.data[i]! * 16 + (of === 'x' ? 12 : 13);
      return inside._matricesTexture.image.data[place]!;
    });
    return at.sort((a, b) => a - b);
  };
  return { scene, drawn };
}

describe('the batch of moving parts', () => {
  it('draws everyone where they are, and nobody who is hidden, gone or out of view', () => {
    const { scene, drawn } = setting();
    const [ann, bob, far] = [somebody(-3), somebody(3), somebody(500)];
    for (const { root } of [ann, bob, far]) {
      scene.add(root);
      atRest(root, scene);
    }
    expect(drawn('x')).toEqual([-3, -3, 3, 3]);
    expect(drawn('y')).toEqual([0, 0, 2, 2]);
    ann.root.position.x = -4;
    bob.limb.visible = false;
    expect(drawn('x')).toEqual([-4, -4, 3]);
    bob.root.visible = false;
    expect(drawn('x')).toEqual([-4, -4]);
    bob.root.visible = bob.limb.visible = true;
    ann.root.removeFromParent();
    expect(drawn('x')).toEqual([3, 3]);
    scene.add(ann.root);
    expect(drawn('x')).toEqual([-4, -4, 3, 3]);
  });

  it('leaves who says they stand still alone, but for what is shown and hidden', () => {
    const { scene, drawn } = setting();
    const ann = somebody(0);
    scene.add(ann.root);
    const rest = atRest(ann.root, scene);
    ann.limb.visible = false;
    expect(drawn('y')).toEqual([0]);
    rest.still = true;
    ann.root.position.y = 1;
    expect(drawn('y')).toEqual([0]);
    ann.limb.visible = true;
    expect(drawn('y')).toEqual([1, 3]);
  });

  it('casts the shadows of those that do', () => {
    const { scene, drawn } = setting();
    const ann = somebody(0);
    scene.add(ann.root);
    atRest(ann.root, scene);
    ann.root.traverse((each) => {
      each.castShadow = false;
    });
    ann.hand.castShadow = true;
    expect(drawn('y', true)).toEqual([2]);
    expect(drawn('y')).toEqual([0, 2]);
  });
});
