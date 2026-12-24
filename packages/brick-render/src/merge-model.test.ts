import { describe, expect, it } from 'vite-plus/test';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from 'three';
import { mergeModel } from './merge-model';

const box = (color: number, x: number) => {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color }));
  mesh.position.x = x;
  return mesh;
};

describe('mergeModel', () => {
  it('makes one mesh of all plastic, with every piece where it was and in its colour', () => {
    const model = new Group();
    model.position.y = 5;
    model.add(box(0xff0000, 0), box(0xff0000, 4), box(0x0000ff, 8));
    const merged = mergeModel(model);
    expect(merged.children).toHaveLength(1);
    const { geometry } = merged.children[0] as Mesh;
    // A box has two faces to a side, which share two of their corners.
    expect(geometry.getIndex()!.count).toBe(108);
    expect(geometry.getAttribute('position').count).toBe(72);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.toArray()).toEqual([-0.5, 4.5, -0.5]);
    expect(geometry.boundingBox!.max.toArray()).toEqual([8.5, 5.5, 0.5]);
    const colour = geometry.getAttribute('color');
    const at = (i: number) => [colour.getX(i), colour.getY(i), colour.getZ(i), colour.getW(i)];
    expect(at(0)).toEqual([1, 0, 0, 1]);
    expect(at(47)).toEqual([1, 0, 0, 1]);
    expect(at(48)).toEqual([0, 0, 1, 1]);
  });

  it('keeps what is see-through apart, and what has a picture on it in its own material', () => {
    const glass = box(0xffffff, 0);
    Object.assign(glass.material, { transparent: true, opacity: 0.5 });
    const poster = box(0xffffff, 2);
    (poster.material as MeshStandardMaterial).map = new Texture();
    const model = new Group();
    model.add(box(0xff0000, 0), glass, poster);
    const meshes = mergeModel(model).children as Mesh[];
    expect(meshes).toHaveLength(3);
    const seen = meshes.find(({ material }) => (material as MeshStandardMaterial).transparent)!;
    expect(seen.geometry.getAttribute('color').getW(0)).toBeCloseTo(0.5);
    const picture = meshes.find(({ material }) => material === poster.material)!;
    expect(picture.geometry.getAttribute('uv').count).toBe(24);
  });

  it('keeps faces facing out when a piece is mirrored', () => {
    const model = new Group();
    model.scale.x = -1;
    model.add(box(0xff0000, 2));
    const { geometry } = mergeModel(model).children[0] as Mesh;
    const at = (name: string, i: number) =>
      new Vector3().fromBufferAttribute(
        geometry.getAttribute(name) as BufferAttribute,
        geometry.getIndex()!.getX(i),
      );
    for (let i = 0; i < geometry.getIndex()!.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at('position', i + k)) as [Vector3, Vector3, Vector3];
      const wound = b.sub(a).cross(c.sub(a)).normalize();
      expect(wound.dot(at('normal', i))).toBeCloseTo(1);
    }
  });

  it('finds corners in common whether or not they came that way, and keeps every face', () => {
    const [shared, apart] = [new BoxGeometry(), new BoxGeometry().toNonIndexed()];
    const corners = (geometry: BufferGeometry) => {
      const model = new Group();
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: 0xff0000 }));
      mesh.position.set(1, 2, 3);
      model.add(mesh);
      // Twice over, as a part of a car is.
      const whole = new Group();
      whole.add(mergeModel(model));
      whole.children[0]!.position.x = 1;
      const merged = (mergeModel(whole).children[0] as Mesh).geometry;
      expect(merged.getAttribute('position').count).toBe(24);
      const drawn = merged.toNonIndexed();
      return ['position', 'normal', 'color'].map((name) => [...drawn.getAttribute(name).array]);
    };
    const moved = new BoxGeometry().toNonIndexed().translate(2, 2, 3);
    expect(corners(apart)[0]).toEqual([...moved.getAttribute('position').array]);
    expect(corners(shared)).toEqual(corners(apart));
  });

  it('merges lines apart from faces', () => {
    const line = () => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
      return new LineSegments(geometry, new LineBasicMaterial({ color: 0x222222 }));
    };
    const model = new Group();
    model.add(line(), line(), box(0xff0000, 0));
    const merged = mergeModel(model);
    expect(merged.children.map((each) => each.type).sort()).toEqual(['LineSegments', 'Mesh']);
  });
});
