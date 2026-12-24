import { BoxGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vite-plus/test';
import { Courier } from './courier.ts';

describe('the courier', () => {
  it('carries a mesh an array at a time, its index as an index, and says when it is all sent', () => {
    const courier = new Courier();
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 80, 80, 80));
    const { attributes, index } = mesh.geometry;
    const sent = new Set<unknown>();
    let done = 0;
    courier.take(mesh, () => done++);
    let frames = 0;
    for (; !done && frames < 200; frames++) {
      courier.load(1 / 120);
      const { geometry } = courier.mesh;
      for (const [name, each] of Object.entries(geometry.attributes))
        if (name !== 'position') sent.add(each);
      if (geometry.index) {
        expect(geometry.index).toBe(index);
        sent.add(geometry.index);
      }
    }
    expect(sent).toEqual(new Set([...Object.values(attributes), index]));
    // A megabyte or two at a steady pace, not all in the first frame.
    expect(frames).toBeGreaterThan(6);
    courier.load(1 / 120);
    expect(Object.keys(courier.mesh.geometry.attributes)).toEqual(['position']);
    expect(courier.mesh.geometry.index).toBeNull();
  });

  it('forgets a mesh that is gone before its turn', () => {
    const courier = new Courier();
    const mesh = new Mesh(new BoxGeometry());
    courier.take(mesh, () => expect.unreachable());
    courier.forget(mesh);
    courier.load(1);
  });
});
