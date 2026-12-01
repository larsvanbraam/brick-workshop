/**
 * Times the engine's heavy paths on the example builds: building and validating, adding pieces
 * one at a time, the static physics solve and the building instructions.
 *
 *   node packages/brick-engine/bench/engine.bench.ts [--full] [--simplex] [example-id ...]
 */
import {
  EXAMPLES,
  getPhysicsLimits,
  createExampleAssembly,
  planInstructionSteps,
  placeBrick,
  sharedPhysicalAssessment,
  validateAssembly,
} from '../src/index.ts';
import type { Assembly } from '../src/index.ts';
import { createHighsSolver, setLinearSolver } from '../src/index.ts';
import highsLoader from 'highs';

const args = process.argv.slice(2);
/** --full also runs the uncapped physics solve on builds past the solver's piece limit. */
const FULL = args.includes('--full');
const ids = args.filter((arg) => !arg.startsWith('--'));
/** --simplex keeps the built-in solver; by default HiGHS solves, as in the studio. */
if (!args.includes('--simplex')) setLinearSolver(createHighsSolver(await highsLoader()));
const PLACE_BUDGET_MS = 20_000;
const examples = ids.length ? EXAMPLES.filter((example) => ids.includes(example.id)) : EXAMPLES;

function time<T>(run: () => T): [T, number] {
  const start = performance.now();
  const value = run();
  return [value, performance.now() - start];
}

const rows: Record<string, string | number>[] = [];
for (const example of examples) {
  const [assembly, build] = time(() => createExampleAssembly(example.id));
  const pieces = assembly.bricks.length;
  // Fresh arrays miss the validation cache.
  const [, validate] = time(() => validateAssembly({ ...assembly, bricks: [...assembly.bricks] }));
  // Adding every piece in turn, as the studio and Claude do. Some example lists put a piece
  // before what holds it, so a piece that doesn't fit yet is retried after the rest.
  let placed = 0;
  let attempts = 0;
  const [, place] = time(() => {
    let next: Assembly = { ...assembly, bricks: [] };
    let pending = assembly.bricks;
    const start = performance.now();
    while (pending.length && performance.now() - start < PLACE_BUDGET_MS) {
      const left = [];
      for (const brick of pending) {
        attempts += 1;
        const result = placeBrick(next, brick);
        if (result.ok) {
          next = result.assembly;
          placed += 1;
        } else left.push(brick);
        if (performance.now() - start > PLACE_BUDGET_MS) break;
      }
      if (left.length === pending.length) break;
      pending = left;
    }
  });
  const physical = { estimateMissingMasses: true, useCatalogMasses: true };
  const [report, physics] = time(() =>
    sharedPhysicalAssessment({ ...assembly, bricks: [...assembly.bricks] }, physical),
  );
  const [fullReport, fullPhysics] =
    pieces > getPhysicsLimits().maxPieces && FULL
      ? time(() =>
          sharedPhysicalAssessment(
            { ...assembly, bricks: [...assembly.bricks] },
            { ...physical, fullCheck: true },
          ),
        )
      : [null, Number.NaN];
  const [, instructions] =
    pieces < 2500 ? time(() => planInstructionSteps(assembly)) : [null, Number.NaN];
  rows.push({
    example: example.id,
    pieces,
    'build ms': Math.round(build),
    'validate ms': Math.round(validate),
    'place-all ms': Math.round(place),
    'placed/s': Math.round((attempts / place) * 1000),
    ...(placed < pieces ? { 'placed (capped)': placed } : {}),
    'physics ms': Math.round(physics),
    gravity: pieces > getPhysicsLimits().maxPieces ? `${report.gravity} (capped)` : report.gravity,
    ...(fullReport ? { 'full physics ms': Math.round(fullPhysics), full: fullReport.gravity } : {}),
    'instructions ms': Math.round(instructions),
  });
  console.log(JSON.stringify(rows.at(-1)));
}
console.table(rows);
