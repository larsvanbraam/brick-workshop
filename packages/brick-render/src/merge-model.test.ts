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
  Vector3,
} from 'three';
import { mergeModel } from './merge-model';

const box = (color: number, x: number) => {
  const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color }));
  mesh.position.x = x;
  return mesh;
};

describe('mergeModel', () => {
  it('makes one mesh of each finish, with every piece where it was', () => {
    const model = new Group();
    model.position.y = 5;
    model.add(box(0xff0000, 0), box(0xff0000, 4), box(0x0000ff, 8));
    const merged = mergeModel(model);
    expect(merged.children).toHaveLength(2);
    const red = (merged.children[0] as Mesh).geometry;
    expect(red.getAttribute('position').count).toBe(72);
    red.computeBoundingBox();
    expect(red.boundingBox!.min.toArray()).toEqual([-0.5, 4.5, -0.5]);
    expect(red.boundingBox!.max.toArray()).toEqual([4.5, 5.5, 0.5]);
  });

  it('keeps faces facing out when a piece is mirrored', () => {
    const model = new Group();
    model.scale.x = -1;
    model.add(box(0xff0000, 2));
    const { geometry } = mergeModel(model).children[0] as Mesh;
    const at = (name: string, i: number) =>
      new Vector3().fromBufferAttribute(geometry.getAttribute(name) as BufferAttribute, i);
    for (let i = 0; i < geometry.getAttribute('position').count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at('position', i + k)) as [Vector3, Vector3, Vector3];
      const wound = b.sub(a).cross(c.sub(a)).normalize();
      expect(wound.dot(at('normal', i))).toBeCloseTo(1);
    }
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
