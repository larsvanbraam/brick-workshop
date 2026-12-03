import { describe, expect, it } from 'vite-plus/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LineSegments, Mesh } from 'three';
import type { BufferGeometry, Group, Material, Object3D } from 'three';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from 'three/addons/materials/LDrawConditionalLineMaterial.js';
import { bakeLDrawParts, parseLDrawParts } from './ldraw-bake-plugin';
import { decodeBakedParts } from './ldraw-baked';
import { COLOR_CONFIG } from './ldraw-materials';

const library = fileURLToPath(new URL('../../../data/ldraw/', import.meta.url));

/** What a part draws, unindexed, in a form two loads can be compared by. */
function describeModel(model: Group) {
  const out: {
    kind: string;
    groups: string;
    codes: string;
    attributes: Record<string, number[]>;
  }[] = [];
  model.traverse((object: Object3D) => {
    if (!(object instanceof Mesh || object instanceof LineSegments)) return;
    const source = object.geometry as BufferGeometry;
    const geometry = source.index ? source.toNonIndexed() : source;
    const materials = [object.material].flat() as Material[];
    out.push({
      kind: `${object.type}${(object as { isConditionalLine?: boolean }).isConditionalLine ? 'c' : ''}`,
      groups: JSON.stringify(source.groups),
      codes: materials.map((material) => material.userData.code).join('/'),
      attributes: Object.fromEntries(
        Object.entries(geometry.attributes).map(([name, attribute]) => [
          name,
          Array.from(attribute.array as ArrayLike<number>),
        ]),
      ),
    });
  });
  return out;
}

describe('baked LDraw parts', () => {
  it.skipIf(!existsSync(join(library, 'LDConfig.ldr')))(
    'decode to the same meshes, lines and colours as parsing the parts',
    async () => {
      const ids = ['3001', '3941', '54200', '3626cp01', '60594'];
      const bytes = await bakeLDrawParts(library, ids);
      const loader = new LDrawLoader();
      loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);
      await loader.preloadMaterials(
        `data:text/plain;charset=utf-8,${encodeURIComponent(COLOR_CONFIG)}`,
      );
      const baked = decodeBakedParts(bytes.buffer as ArrayBuffer, loader);
      // The reference: the same parts parsed by the loader, as the browser would.
      const again = await parseLDrawParts(library, ids);
      expect(Object.keys(baked).sort()).toEqual([...ids].sort());
      for (const id of ids) {
        const decoded = describeModel(baked[id]);
        const parsed = describeModel(again[id]);
        expect(decoded.length).toBeGreaterThan(0);
        expect(
          decoded.map(({ attributes, ...rest }) => ({ ...rest, names: Object.keys(attributes) })),
        ).toEqual(
          parsed.map(({ attributes, ...rest }) => ({ ...rest, names: Object.keys(attributes) })),
        );
        // Colouring clones a part; its conditional lines must stay conditional.
        expect(describeModel(baked[id].clone(true)).map((object) => object.kind)).toEqual(
          parsed.map((object) => object.kind),
        );
        // Lines come back unindexed, as the loader makes them; the batches rely on it.
        baked[id].traverse((object) => {
          if (object instanceof LineSegments) expect(object.geometry.index).toBeNull();
        });
        // Every value within a fraction of an LDraw unit (normals within a fraction of a degree).
        decoded.forEach((object, index) => {
          for (const [name, values] of Object.entries(object.attributes)) {
            const reference = parsed[index].attributes[name];
            expect(values.length).toBe(reference.length);
            const worst = values.reduce(
              (most, value, at) => Math.max(most, Math.abs(value - reference[at])),
              0,
            );
            expect(worst).toBeLessThan(0.01);
          }
        });
        baked[id].traverse((object) => {
          if (object instanceof Mesh || object instanceof LineSegments)
            for (const material of [object.material].flat())
              expect((material as Material).isMaterial).toBe(true);
        });
      }
    },
    120000,
  );
});
