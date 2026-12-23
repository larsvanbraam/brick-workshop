import { describe, expect, it } from 'vite-plus/test';
import {
  BatchedMesh,
  BoxGeometry,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
} from 'three';
import { keepDrawList } from './draw-list';
import { LDrawBatch } from './ldraw-batches';

const material = new MeshBasicMaterial();

/** A batch of boxes and balls strewn about, the same every time. */
function strewn() {
  const batch = new BatchedMesh(200, 5000, 20000, material);
  batch.sortObjects = false;
  batch.position.set(3, 0, -4);
  batch.updateMatrixWorld();
  const kinds = [new BoxGeometry(), new SphereGeometry(2, 8, 6)].map((each) =>
    batch.addGeometry(each),
  );
  for (let i = 0; i < 120; i++) {
    const id = batch.addInstance(kinds[i % 2]!);
    batch.setMatrixAt(
      id,
      new Matrix4().makeTranslation(((i * 37) % 80) - 40, i % 7, ((i * 53) % 90) - 45 + i * 0.013),
    );
  }
  return batch;
}

const looking = (yaw: number) => {
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 60);
  camera.rotation.y = yaw;
  camera.updateMatrixWorld();
  return camera;
};

const glass = new MeshBasicMaterial({ transparent: true });

function drawn(batch: BatchedMesh, camera: PerspectiveCamera, shadow = false, finish = material) {
  if (shadow)
    batch.onBeforeShadow(
      null as never,
      null as never,
      camera,
      camera,
      batch.geometry,
      material,
      null as never,
    );
  else
    batch.onBeforeRender(
      null as never,
      null as never,
      camera,
      batch.geometry,
      finish,
      null as never,
    );
  const inside = batch as unknown as {
    _multiDrawCount: number;
    _multiDrawStarts: Int32Array;
    _multiDrawCounts: Int32Array;
    _indirectTexture: { image: { data: Uint32Array } };
  };
  // What has nothing to draw may be on the list or not.
  return Array.from({ length: inside._multiDrawCount }, (_, i) => [
    inside._multiDrawStarts[i],
    inside._multiDrawCounts[i],
    inside._indirectTexture.image.data[i],
  ]).filter(([, count]) => count);
}

describe('keepDrawList', () => {
  it('draws what three would, whatever changes', () => {
    const [plain, kept] = [strewn(), strewn()];
    keepDrawList(kept);
    const same = (yaw: number, shadow = false) => {
      const camera = looking(yaw);
      const list = drawn(plain, camera, shadow);
      expect(drawn(kept, camera, shadow)).toEqual(list);
      return list.length;
    };
    expect(same(0)).toBeLessThan(120);
    same(2);
    for (const batch of [plain, kept]) batch.setMatrixAt(5, new Matrix4().makeTranslation(0, 0, 9));
    same(2);
    same(3.1);
    for (const batch of [plain, kept]) batch.setVisibleAt(5, false);
    same(3.1);
    for (const batch of [plain, kept]) batch.perObjectFrustumCulled = false;
    // Three goes over it again only when told: it has no way to see that the culling went.
    (plain as unknown as { _visibilityChanged: boolean })._visibilityChanged = true;
    expect(same(1)).toBe(119);
    for (const batch of [plain, kept]) batch.deleteInstance(9);
    expect(same(1)).toBe(118);
  });

  it('draws what is see-through from the back to the front', () => {
    const [plain, kept] = [strewn(), strewn()];
    keepDrawList(kept);
    plain.sortObjects = kept.sortObjects = true;
    for (const yaw of [0, 0.4, 3, 1]) {
      const camera = looking(yaw);
      expect(drawn(kept, camera, false, glass)).toEqual(drawn(plain, camera, false, glass));
    }
  });

  it('has every piece in view again after a shadow of a few', () => {
    const batch = strewn();
    keepDrawList(batch);
    batch.perObjectFrustumCulled = false;
    const camera = looking(0);
    expect(drawn(batch, camera)).toHaveLength(120);
    // Shadows are culled whether or not the view is.
    batch.perObjectFrustumCulled = false;
    expect(drawn(batch, camera, true).length).toBeLessThan(120);
    expect(drawn(batch, camera)).toHaveLength(120);
  });
});

describe('a batch that lies still', () => {
  it('is the right way up all the same, its later layers too', () => {
    const scene = new Scene();
    scene.matrixAutoUpdate = false;
    const batch = new LDrawBatch(undefined, { cullEach: false });
    batch.object.matrixAutoUpdate = false;
    scene.add(batch.object);
    scene.updateMatrixWorld();
    const scales = () => batch.lines.map(({ matrixWorld }) => matrixWorld.elements[5]);
    expect(scales()).toEqual([-0.05, -0.05, -0.05, -0.05]);
    batch.dispose();
    scene.updateMatrixWorld();
    expect(scales()).toEqual([-0.05, -0.05, -0.05, -0.05]);
  });
});
