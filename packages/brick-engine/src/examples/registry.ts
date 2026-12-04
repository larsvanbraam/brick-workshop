import { BUILD_AREA, MAX_BUILD_AREA, placeBrick, validateAssembly } from '../core.ts';
import type { Assembly, Brick } from '../core.ts';
import { smoothAssembly } from '../smoothing.ts';
import type { ExampleDefinition, ExampleMetadata } from './types.ts';
import { courtyardHouse } from './courtyard-house.ts';
import { catalogSampler } from './catalog-sampler.ts';
import { seasideLighthouse } from './seaside-lighthouse.ts';
import { flowerStall } from './flower-stall.ts';
import { nordiskaMuseet } from './nordiska-museet.ts';
import { castle } from './castle.ts';
import { bakery } from './bakery.ts';
import { wishingWell } from './wishing-well.ts';
import { jailTower } from './jail-tower.ts';
import { hillValley } from './hill-valley.ts';
import { steamTrain } from './steam-train-example.ts';
import { trainTrackYard } from './train-track-yard.ts';
import { westernTown } from './western-town.ts';
import { domTower } from './dom-tower.ts';
import { academiegebouw } from './academiegebouw.ts';
import { retroDesk } from './retro-desk.ts';

/** A piece in words, for error messages: its ID, part, colour and place. */
function describePiece(brick: Brick): string {
  const turned = [
    brick.rotation ? `turned ${brick.rotation}°` : '',
    brick.facing ? `facing ${brick.facing}` : '',
    brick.tilt ? 'tilted' : '',
    brick.yaw ? `yawed ${brick.yaw}°` : '',
  ].filter(Boolean);
  return `${brick.id} (part ${brick.partId}, colour ${brick.color}) at x ${brick.x}, y ${brick.y}, z ${brick.z}${turned.length ? `, ${turned.join(', ')}` : ''}`;
}

export function createExampleRegistry(definitions: readonly ExampleDefinition[]) {
  const byId = new Map<string, ExampleDefinition>();
  const templates = new Map<string, Assembly>();
  for (const definition of definitions) {
    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(definition.id) ||
      !definition.name.trim() ||
      !Number.isInteger(definition.expectedPieceCount) ||
      definition.expectedPieceCount < 0 ||
      (definition.buildArea !== undefined &&
        (!Number.isInteger(definition.buildArea) ||
          definition.buildArea < BUILD_AREA ||
          definition.buildArea > MAX_BUILD_AREA))
    )
      throw new Error(`Invalid example metadata: ${definition.id}`);
    if (byId.has(definition.id)) throw new Error(`Duplicate example ID: ${definition.id}`);
    byId.set(definition.id, definition);
  }
  const examples: readonly ExampleMetadata[] = Object.freeze(
    definitions.map(({ id, name, tags, expectedPieceCount, buildArea }) =>
      Object.freeze({
        id,
        name,
        tags: Object.freeze([...tags]),
        expectedPieceCount,
        ...(buildArea === undefined ? {} : { buildArea }),
      }),
    ),
  );
  return {
    examples,
    createAssembly(exampleId: string): Assembly {
      const definition = byId.get(exampleId);
      if (!definition) throw new Error(`Unknown example: ${exampleId}`);
      const template = templates.get(exampleId);
      if (template) return structuredClone(template);
      let assembly: Assembly = {
        name: definition.name,
        bricks: [],
        ...(definition.buildArea === undefined ? {} : { buildArea: definition.buildArea }),
      };
      const drawn: Omit<Brick, 'id'>[] = [];
      definition.build((partId, color, x, y, z, rotation = 0, options) => {
        const { facing, upsideDown, tilt, strung, yaw } = options ?? {};
        drawn.push({
          partId,
          color,
          x,
          y,
          z,
          rotation,
          ...(facing ? { facing } : {}),
          ...(upsideDown ? { upsideDown: true as const } : {}),
          ...(tilt ? { tilt } : {}),
          ...(strung ? { strung } : {}),
          ...(yaw ? { yaw } : {}),
        });
      });
      // Pieces are laid bottom-up whatever order they were drawn in: upright ones by height,
      // then tilted frames on their hinges, then pieces mounted on side studs. The sort is
      // stable, so a list drawn in that order keeps it.
      const stage = (piece: Omit<Brick, 'id'>) => (piece.facing ? 2 : piece.tilt ? 1 : 0);
      const bricks: Brick[] = drawn
        .map((piece, index) => ({ piece, index }))
        .sort(
          (a, b) => stage(a.piece) - stage(b.piece) || a.piece.y - b.piece.y || a.index - b.index,
        )
        .map(({ piece }, index) => ({
          id: `${definition.brickIdPrefix ?? definition.name}-${index + 1}`,
          ...piece,
        }));
      // Checking the finished build once keeps large examples linear; only a failing build is
      // replayed piece by piece, to name the first piece that breaks it.
      if (validateAssembly({ ...assembly, bricks }).length)
        for (const [index, brick] of bricks.entries()) {
          const result = placeBrick(assembly, brick);
          if (!result.ok) {
            const placed = new Map(assembly.bricks.map((other) => [other.id, other]));
            const problems = result.issues
              .filter((issue) => issue.brickId === brick.id)
              .map((issue) =>
                issue.message.replace(/piece (\S+)\.$/, (whole, id: string) =>
                  placed.has(id) ? `${describePiece(placed.get(id)!)}.` : whole,
                ),
              );
            throw new Error(
              `${definition.id}: piece ${index + 1} of ${bricks.length}, ${describePiece(brick)}, does not fit. ${problems.join(' ')}`,
            );
          }
          assembly = result.assembly;
        }
      assembly = { ...assembly, bricks };
      const drawnCount = bricks.length;
      for (const pass of definition.smooth ?? []) {
        let serial = assembly.bricks.length;
        assembly = smoothAssembly(assembly, {
          ...pass,
          nextId: () => `${definition.brickIdPrefix ?? definition.name}-${++serial}`,
        }).assembly;
      }
      if (assembly.bricks.length !== definition.expectedPieceCount) {
        const smoothed = assembly.bricks.length - drawnCount;
        throw new Error(
          `${definition.id}: expected ${definition.expectedPieceCount} pieces, got ${assembly.bricks.length} (${drawnCount} drawn${definition.smooth?.length ? ` and ${smoothed} from smoothing` : ''}); set expectedPieceCount to ${assembly.bricks.length} if the change was meant.`,
        );
      }
      templates.set(exampleId, assembly);
      return structuredClone(assembly);
    },
  };
}

const registry = /* @__PURE__ */ createExampleRegistry([
  courtyardHouse,
  catalogSampler,
  seasideLighthouse,
  flowerStall,
  nordiskaMuseet,
  castle,
  hillValley,
  westernTown,
  bakery,
  wishingWell,
  jailTower,
  trainTrackYard,
  steamTrain,
  domTower,
  academiegebouw,
  retroDesk,
]);
export const EXAMPLES = registry.examples;
export const createExampleAssembly = registry.createAssembly;

export function createDemoAssembly(): Assembly {
  return createExampleAssembly('courtyard-house');
}
