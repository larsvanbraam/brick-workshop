import { memo, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { Courier } from '@brick-workshop/render/courier';
import type { FarChunk } from './world/far.ts';
import { EDGE_STEPS } from './world/far-mesh.ts';
import type { FrameWork } from './frame-work.ts';
import { WorldStore } from './world-store.ts';

/**
 * Far chunks in the finish the pieces have close by, so the line where one look gives way to the
 * next is not a change of light. Their faces turn the right way round whichever way the scene's z
 * runs (see `FarMesh`), so only their fronts are drawn.
 *
 * The shader gives them what reads as bricks rather than blocks from afar: a stud on every stud
 * of a studded top, lit on one side and shadowed on the other; a dark seam round every face, where
 * two pieces meet; and on a side that stands for a stack of bricks, a seam at every brick layer.
 * Each fades out as it shrinks toward a pixel, before it would shimmer.
 */
const material = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.35,
  metalness: 0,
  side: FrontSide,
});
material.onBeforeCompile = (shader) => {
  const shared = /* glsl */ `
    varying vec4 vFarEdge;
    varying float vFarStyle;
    varying vec3 vFarPos;
  `;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute vec4 farEdge;
      attribute vec4 farStyle;
      ${shared}`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vFarEdge = farEdge * ${(65535 / EDGE_STEPS).toFixed(6)};
      vFarStyle = farStyle.x;
      vFarPos = position;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${shared}`)
    .replace(
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
      {
        int style = int(vFarStyle + 0.5);
        float shade = 1.0;
        // A seam round the face, about a twentieth of a stud wide and never under a pixel.
        if ((style & 4) == 0) {
          vec2 size = vFarEdge.zw;
          vec2 toEdge = min(vFarEdge.xy, size - vFarEdge.xy);
          vec2 px = max(fwidth(vFarEdge.xy), vec2(1e-4));
          vec2 width = max(vec2(0.04), px * 0.6);
          vec2 line = 1.0 - smoothstep(width, width + px, toEdge);
          float fade = 1.0 - smoothstep(0.1, 0.4, max(px.x, px.y));
          shade *= 1.0 - 0.3 * max(line.x, line.y) * fade;
        }
        // A seam at every brick layer, three plates apart.
        if ((style & 2) != 0) {
          float layer = 1.2;
          float toSeam = abs(fract(vFarPos.y / layer + 0.5) - 0.5) * layer;
          float px = max(fwidth(vFarPos.y), 1e-4);
          float width = max(0.04, px * 0.6);
          float line = 1.0 - smoothstep(width, width + px, toSeam);
          float fade = 1.0 - smoothstep(0.1, 0.4, px);
          shade *= 1.0 - 0.28 * line * fade;
        }
        // A stud in the middle of every stud of the face: lit across its top, its rim catching
        // a little shade, and its shadow falling on the face beside it.
        if ((style & 1) != 0) {
          vec2 cell = fract(vFarPos.xz) - 0.5;
          float px = max(max(fwidth(vFarPos.x), fwidth(vFarPos.z)), 1e-4);
          float radius = 0.3;
          float disc = 1.0 - smoothstep(radius - px, radius + px, length(cell));
          float shadowDisc = 1.0 - smoothstep(radius - px, radius + px, length(cell - vec2(0.07, -0.07)));
          float rim = smoothstep(radius - 0.08, radius, length(cell)) * disc;
          float fade = 1.0 - smoothstep(0.12, 0.35, px);
          shade *= mix(1.0, 1.0 + 0.14 * disc - 0.18 * rim - 0.35 * max(shadowDisc - disc, 0.0), fade);
        }
        diffuseColor.rgb *= shade;
      }`,
    );
};

/**
 * A far chunk as one plain mesh, its triangles built off the main thread (see `farChunk` and
 * `brickChunk`): only handed to the GPU here, so a ring of them costs the page little.
 */
export function farMesh(chunk: FarChunk) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(chunk.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(chunk.normals, 4, true));
  geometry.setAttribute('color', new BufferAttribute(chunk.colors, 4, true));
  geometry.setAttribute('farEdge', new BufferAttribute(chunk.edges, 4, true));
  geometry.setAttribute('farStyle', new BufferAttribute(chunk.styles, 4));
  geometry.setIndex(new BufferAttribute(chunk.indices, 1));
  geometry.computeBoundingSphere();
  const built = new Mesh(geometry, material);
  built.raycast = () => {};
  built.matrixAutoUpdate = false;
  return built;
}

/** The far chunks. */
export class FarStore extends WorldStore<FarChunk> {}

/**
 * The chunks built in full and on show. A chunk goes in the world some frames before it is drawn
 * (it waits its turn and is built a slice a frame), so its far look stays until it is in here:
 * hiding the far look sooner would leave a hole while the full chunk is built.
 */
export class ShownChunks {
  private keys: ReadonlySet<string> = new Set();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.keys;

  add(key: string) {
    if (this.keys.has(key)) return;
    this.keys = new Set(this.keys).add(key);
    this.changed();
  }

  delete(key: string) {
    if (!this.keys.has(key)) return;
    const next = new Set(this.keys);
    next.delete(key);
    this.keys = next;
    this.changed();
  }

  private changed() {
    for (const listener of this.listeners) listener();
  }
}

/**
 * Every far chunk, each its own mesh. One comes or goes nearly every frame
 * while the walker moves, so they are put in and taken out by hand: a list of a hundred and more
 * for React to go through each time cost several milliseconds of the frame.
 */
export const FarLayer = memo(function FarLayer({
  store,
  shown,
  work,
}: {
  store: FarStore;
  /** Chunks shown in full: their far look is hidden. */
  shown: ShownChunks;
  work: FrameWork;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const [group] = useState(() => new Group());
  const [courier] = useState(() => new Courier());
  useEffect(() => {
    /** `before` is the look a chunk had, on show until the one that takes its place has been sent. */
    const looks = new Map<string, { chunk: FarChunk; mesh: Mesh; before?: Mesh }>();
    group.add(courier.mesh);
    const remove = (mesh: Mesh) => {
      group.remove(mesh);
      courier.forget(mesh);
      mesh.geometry.dispose();
    };
    const drop = (key: string) => {
      const look = looks.get(key);
      if (!look) return;
      remove(look.mesh);
      if (look.before) remove(look.before);
      looks.delete(key);
    };
    const update = () => {
      const chunks = store.all;
      const full = shown.getSnapshot();
      for (const key of looks.keys()) if (!chunks.has(key)) drop(key);
      for (const [key, chunk] of chunks) {
        const was = looks.get(key);
        // Under a chunk built in full it is only hidden: it is there at once when that goes.
        const visible = !full.has(key);
        if (was?.chunk === chunk) {
          was.mesh.visible = visible;
          if (was.before) was.before.visible = visible;
          continue;
        }
        const mesh = farMesh(chunk);
        mesh.visible = visible;
        // A look that never got to be shown itself makes way at once for whoever is still up.
        const pending = was && !was.mesh.parent;
        if (pending) remove(was.mesh);
        const look = { chunk, mesh, before: pending ? was.before : was?.mesh };
        if (!pending && was?.before) remove(was.before);
        looks.set(key, look);
        const show = () => {
          group.add(mesh);
          if (look.before) remove(look.before);
          look.before = undefined;
          invalidate();
        };
        // Behind the loading screen there is no frame to spare.
        if (work.rush) show();
        else courier.take(mesh, show);
      }
      invalidate();
    };
    update();
    const stops = [store.subscribe(update), shown.subscribe(update)];
    return () => {
      for (const stop of stops) stop();
      for (const key of [...looks.keys()]) drop(key);
    };
  }, [store, shown, group, courier, work, invalidate]);
  useFrame((_, delta) => courier.load(delta));
  return <primitive object={group} matrixAutoUpdate={false} dispose={null} />;
});
