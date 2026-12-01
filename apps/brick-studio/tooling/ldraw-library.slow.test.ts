import { describe, expect, it, vi } from 'vite-plus/test';
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, Group, LineSegments, LoadingManager, Matrix4, Raycaster, Vector3 } from 'three';
import { FLUSH_LEAVES, LDrawBatch, canBatchLDrawModel } from '@brick-workshop/render/ldraw-batches';
import { LDRAW_SCALE, getLDrawModelOffset, worldZ } from '@brick-workshop/render/scene-frame';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from 'three/addons/materials/LDrawConditionalLineMaterial.js';
import { PARTS, footprint, getLDrawTransform } from '@brick-workshop/engine';
import { cloneLDrawModel } from '@brick-workshop/render/ldraw-materials';
import { collectLibrary } from '@brick-workshop/render/ldraw-library';

/**
 * Parts whose drawn shape deliberately reaches past their box. A horse's neck and head and a
 * saddle's flaps rise above theirs (see "Horses and riders" in the brick-engine README), so their height is not checked.
 */
const OVERHANGING_HEIGHT = ['4493c01', '4491b'];
/** A sail's hemmed luff reaches this far (LDraw units) past its box on the mast's side, as cloth wraps one. */
const OVERHANGING_SIDES: Readonly<
  Record<string, Partial<Record<'x' | 'z', readonly [number, number]>>>
> = {
  u66: { x: [37, 0] },
  '74746': { x: [9, 9] },
  // The older latticed pane's joint reaches a LDU past the footprint 60607 is measured to.
  '2529': { z: [1, 0] },
  // A switch's command rod and tongue reach a few LDU past the end of its route's box.
  '75541-f1': { x: [0, 5] },
  '75541-f2': { x: [0, 5] },
  '75542-f1': { x: [0, 5] },
  '75542-f2': { x: [0, 5] },
};
/**
 * How far, in LDU, each clip plate's clip reaches below the plate's underside and above its
 * studs: the clip is taller than the plate, by less than the half-plate steps pieces sit in.
 * Wheel pins hang under their plate the same way, minifigure hips and necks rise into the
 * piece above, and hair and hats fall round the head below their base.
 */
const CLIP_DIPS: Readonly<Record<string, number>> = {
  '4081b': 2,
  '60470a': 2,
  '63868': 1.45,
  '4600': 2,
  '3815c01': 7,
  '76382p00': 8,
  '3901': 18,
  '21268': 20,
  '29633': 32,
  '3624': 7,
  '13565': 12,
  // A train bogie's wheel flanges hang a plate below the treads it stands on, beside the rails.
  '2878c01': 8,
};

// Loads and measures every installed part, so it runs with the slow tests (`pnpm test`, not
// `pnpm test:fast`).
describe('local LDraw assets', () => {
  const installedLibrary = fileURLToPath(new URL('../../../data/ldraw/', import.meta.url));
  it.skipIf(!existsSync(join(installedLibrary, 'LDConfig.ldr')))(
    'matches every installed native mesh to its supported envelope and centre',
    async () => {
      vi.stubGlobal('ProgressEvent', class extends Event {});
      try {
        const { assets, manifest } = await collectLibrary(installedLibrary);
        const manager = new LoadingManager();
        manager.setURLModifier((url) => {
          if (url.startsWith('data:')) return url;
          const key = posix.normalize(url.replace(/^\/ldraw\//, '')).replace(/^\.\.\//, '');
          const text = assets.get(key) ?? assets.get(`parts/${key}`) ?? assets.get(`p/${key}`);
          if (text === undefined) throw new Error(`Missing mesh dependency: ${key}`);
          return `data:text/plain,${encodeURIComponent(text)}`;
        });
        const loader = new LDrawLoader(manager)
          .setPartsLibraryPath('/ldraw/')
          .setFileMap(manifest.fileMap)
          .setConditionalLineMaterial(LDrawConditionalLineMaterial);
        await loader.preloadMaterials(
          `data:text/plain,${encodeURIComponent(assets.get('LDConfig.ldr')!)}`,
        );
        for (const part of PARTS) {
          const model = await loader.loadAsync(`/ldraw/parts/${part.id}.dat`);
          if (canBatchLDrawModel(model)) {
            const bricks = ([0, 90, 180, 270] as const).map((rotation, index) => ({
              id: `native-${index}`,
              partId: part.id,
              color: 4,
              x: index * 16,
              y: 0,
              z: 0,
              rotation,
            }));
            const batch = new LDrawBatch((part, color) => cloneLDrawModel(part, color, loader));
            batch.update(
              bricks.map((brick) => ({ brick, model })),
              64,
            );
            const reference = new Group();
            for (const brick of bricks) {
              const size = footprint(brick);
              const root = new Group();
              root.position.set(
                brick.x + size.width / 2 - 32,
                0,
                worldZ(brick.z + size.depth / 2, 64),
              );
              const origin = new Group();
              origin.position.fromArray(getLDrawModelOffset(brick));
              const native = model.clone(true);
              // The full LDraw turn: some parts show upside down when turned half round.
              const [a, b, c, d, e, f, g, h, i] = getLDrawTransform(brick).matrix;
              native.matrixAutoUpdate = false;
              // A door leaf stands a hair proud of its frame in the batch (see `FLUSH_LEAVES`).
              const proud = FLUSH_LEAVES[part.id] ?? 0;
              native.matrix
                .set(a, b, c, a * proud, d, e, f, d * proud, g, h, i, g * proud, 0, 0, 0, 1)
                .premultiply(new Matrix4().makeScale(...LDRAW_SCALE));
              native.traverse((object) => {
                object.userData.brickId = brick.id;
                if (object instanceof LineSegments) object.raycast = () => {};
              });
              origin.add(native);
              root.add(origin);
              reference.add(root);
            }
            reference.updateMatrixWorld(true);
            batch.object.updateMatrixWorld(true);
            // Precise: arms and other sub-parts turned off the axes would swell a box of boxes.
            const expectedBounds = new Box3().setFromObject(reference, true);
            const actualBounds = new Box3().setFromObject(batch.object);
            expect(
              actualBounds.min.distanceTo(expectedBounds.min),
              `${part.id} batched minimum`,
            ).toBeLessThan(0.0001);
            expect(
              actualBounds.max.distanceTo(expectedBounds.max),
              `${part.id} batched maximum`,
            ).toBeLessThan(0.0001);
            for (const brick of bricks) {
              const size = footprint(brick);
              const ray = new Raycaster(
                new Vector3(
                  brick.x + size.width / 2 - 32 + 0.123,
                  part.height * 0.4 + 4,
                  worldZ(size.depth / 2, 64) + 0.217,
                ),
                new Vector3(0, -1, 0),
              );
              const expected = ray.intersectObject(reference)[0];
              const actual = ray.intersectObject(batch.object)[0];
              expect(Boolean(actual), `${part.id} face hit`).toBe(Boolean(expected));
              if (actual && expected) {
                expect(
                  actual.point.distanceTo(expected.point),
                  `${part.id} hit position`,
                ).toBeLessThan(0.0001);
                expect(
                  actual.object.userData.brickIds[actual.batchId!],
                  `${part.id} selected instance`,
                ).toBe(expected.object.userData.brickId);
              }
            }
            batch.dispose();
          }
          const bounds = new Box3().setFromObject(model, true);
          // A quarter turn either way (90 or 270) swaps the width and depth along x and z.
          const quarterTurn = part.ldrawRotation === 90 || part.ldrawRotation === 270;
          if (
            part.clearance === 'reserved' ||
            [
              '3193a',
              '3192a',
              '60616a',
              '60623',
              '60601',
              '60602',
              '86210',
              '60607',
              '2529',
              '60608',
              '57895',
              '2494',
              '3861c',
              '3853',
            ].includes(part.id)
          ) {
            for (const [axis, extent] of [
              ['x', (quarterTurn ? part.depth : part.width) * 20],
              ['z', (quarterTurn ? part.width : part.depth) * 20],
            ] as const) {
              const center = part.ldrawCenter?.[axis] ?? 0;
              const [before, after] = OVERHANGING_SIDES[part.id]?.[axis] ?? [0, 0];
              expect(
                bounds.min[axis],
                `${part.id} reserved ${axis} minimum`,
              ).toBeGreaterThanOrEqual(center - extent / 2 - before - 0.005);
              expect(bounds.max[axis], `${part.id} reserved ${axis} maximum`).toBeLessThanOrEqual(
                center + extent / 2 + after + 0.005,
              );
            }
            if (OVERHANGING_HEIGHT.includes(part.id)) {
              model.traverse((object) => {
                if ('geometry' in object) (object.geometry as { dispose(): void }).dispose();
              });
              continue;
            }
            const baseY = part.ldrawBaseY ?? part.height * 8;
            // Clips in front of a plate dip a little below its underside, less than the half-plate
            // steps pieces are placed in, so the plate's own underside stays its base.
            const dip = CLIP_DIPS[part.id] ?? 0;
            expect(bounds.max.y, `${part.id} native base`).toBeLessThanOrEqual(baseY + dip + 0.01);
            expect(bounds.min.y, `${part.id} reserved height`).toBeGreaterThanOrEqual(
              baseY - part.height * 8 - 4 - dip - 0.01,
            );
            model.traverse((object) => {
              if ('geometry' in object) (object.geometry as { dispose(): void }).dispose();
            });
            continue;
          }
          expect(bounds.max.x - bounds.min.x, `${part.id} width`).toBeCloseTo(
            (quarterTurn ? part.depth : part.width) * 20,
            2,
          );
          expect(bounds.max.z - bounds.min.z, `${part.id} depth`).toBeCloseTo(
            (quarterTurn ? part.width : part.depth) * 20,
            2,
          );
          expect(bounds.max.y, `${part.id} body height`).toBeCloseTo(
            part.ldrawBaseY ?? part.height * 8,
            2,
          );
          expect(bounds.min.y, `${part.id} top`).toBeGreaterThanOrEqual(
            (part.ldrawBaseY ?? part.height * 8) - part.height * 8 - 4.01,
          );
          expect((bounds.max.x + bounds.min.x) / 2, `${part.id} centre X`).toBeCloseTo(
            part.ldrawCenter?.x ?? 0,
            2,
          );
          expect((bounds.max.z + bounds.min.z) / 2, `${part.id} centre Z`).toBeCloseTo(
            part.ldrawCenter?.z ?? 0,
            2,
          );
          model.traverse((object) => {
            if ('geometry' in object) (object.geometry as { dispose(): void }).dispose();
          });
        }
      } finally {
        vi.unstubAllGlobals();
      }
    },
    // It loads and measures every installed part: about 15 s alone, and more than twice that
    // while the whole suite runs in parallel.
    120_000,
  );
});
