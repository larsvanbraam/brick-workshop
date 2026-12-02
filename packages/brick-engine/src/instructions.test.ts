import { describe, expect, it } from 'vite-plus/test';
import {
  EXAMPLES,
  assessInstructionSteps,
  createExampleAssembly,
  footprint,
  planInstructionSteps,
  validateAssembly,
} from './index.ts';
import type { Assembly, Brick } from './index.ts';

const brick = (id: string, partId: string, x: number, y: number, z: number): Brick => ({
  id,
  partId,
  color: 4,
  x,
  y,
  z,
  rotation: 0,
});

/** The large museum takes too long to check piece by piece, so these tests use the smaller builds. */
const SMALL_EXAMPLES = EXAMPLES.filter((example) => example.expectedPieceCount < 2500);

describe('planInstructionSteps', () => {
  it.each(SMALL_EXAMPLES.map((example) => example.id))(
    'orders every piece of %s once, with each stage valid and buildable',
    (id) => {
      const assembly = createExampleAssembly(id);
      const steps = planInstructionSteps(assembly);
      const byId = new Map(assembly.bricks.map((entry) => [entry.id, entry]));
      const order = steps.flatMap((step) => step.brickIds);
      expect(order.toSorted()).toEqual(assembly.bricks.map((entry) => entry.id).toSorted());
      const placed: Brick[] = [];
      for (const [index, step] of steps.entries()) {
        expect(step.number).toBe(index + 1);
        // Copies built side by side follow one copy, whose pieces are the step's limit; copies
        // in different colours all show in the callout, so its limits cover them all.
        const copies = step.section?.copies ?? 1;
        const shown = step.section?.colorsVary
          ? step.brickIds.length
          : step.brickIds.length / copies;
        expect(Number.isInteger(step.brickIds.length / copies)).toBe(true);
        expect(shown).toBeLessThanOrEqual(6);
        expect(step.parts.length).toBeLessThanOrEqual(4);
        expect(step.parts.reduce((sum, part) => sum + part.quantity, 0)).toBe(shown);
        // Each piece is valid in placing order, so a step's own pieces build up correctly too.
        for (const brickId of step.brickIds) {
          placed.push(byId.get(brickId)!);
          expect(validateAssembly({ ...assembly, bricks: placed })).toEqual([]);
        }
      }
    },
    20_000,
  );

  it('places a piece only after everything it rests on, on top of its own step only squarely', () => {
    const assembly = createExampleAssembly(EXAMPLES[0].id);
    const steps = planInstructionSteps(assembly);
    const stepOf = new Map(
      steps.flatMap((step) => step.brickIds.map((brickId) => [brickId, step.number] as const)),
    );
    const orderOf = new Map(steps.flatMap((step) => step.brickIds).map((id, index) => [id, index]));
    for (const upper of assembly.bricks)
      for (const lower of assembly.bricks) {
        const upperSize = footprint(upper);
        const lowerSize = footprint(lower);
        if (
          lower.y + lowerSize.height === upper.y &&
          upper.x < lower.x + lowerSize.width &&
          lower.x < upper.x + upperSize.width &&
          upper.z < lower.z + lowerSize.depth &&
          lower.z < upper.z + upperSize.depth
        ) {
          expect(orderOf.get(lower.id)!).toBeLessThan(orderOf.get(upper.id)!);
          // Within one step a piece may only sit squarely on another, hiding none of it.
          if (stepOf.get(lower.id) === stepOf.get(upper.id)) {
            expect(upper.x).toBeGreaterThanOrEqual(lower.x);
            expect(upper.z).toBeGreaterThanOrEqual(lower.z);
            expect(upper.x + upperSize.width).toBeLessThanOrEqual(lower.x + lowerSize.width);
            expect(upper.z + upperSize.depth).toBeLessThanOrEqual(lower.z + lowerSize.depth);
          }
        }
      }
  });

  it('keeps steps small, nearby and grouped by part', () => {
    const assembly: Assembly = {
      name: 'Rows',
      bricks: [
        ...[0, 2, 4, 6, 8, 10].map((x) => brick(`near-${x}`, '3003', x, 0, 0)),
        brick('far', '3003', 14, 0, 14),
      ],
    };
    const steps = planInstructionSteps(assembly, { maxPiecesPerStep: 4, maxStepSpread: 2 });
    expect(steps.map((step) => step.brickIds)).toEqual([
      ['near-0', 'near-2', 'near-4', 'near-6'],
      ['near-8', 'near-10'],
      ['far'],
    ]);
    expect(steps[0].parts).toEqual([{ partId: '3003', color: 4, quantity: 4 }]);
  });

  it('builds a column in one step and finishes it before moving away', () => {
    const assembly: Assembly = {
      name: 'Stack',
      bricks: [
        brick('base', '3003', 0, 0, 0),
        brick('middle', '3003', 0, 3, 0),
        brick('top', '3003', 0, 6, 0),
        brick('away', '3003', 12, 0, 12),
      ],
    };
    expect(planInstructionSteps(assembly).map((step) => step.brickIds)).toEqual([
      ['base', 'middle', 'top'],
      ['away'],
    ]);
  });

  it('keeps a wider piece on top of a step piece for the next step', () => {
    const assembly: Assembly = {
      name: 'Cap',
      bricks: [brick('post', '3005', 0, 0, 0), brick('cap', '3003', 0, 3, 0)],
    };
    expect(planInstructionSteps(assembly).map((step) => step.brickIds)).toEqual([
      ['post'],
      ['cap'],
    ]);
  });

  it('avoids single-piece steps in the example builds', () => {
    for (const { id } of SMALL_EXAMPLES) {
      const steps = planInstructionSteps(createExampleAssembly(id), {
        maxPiecesPerStep: 12,
        maxKindsPerStep: 6,
        maxStepSpread: 8,
      });
      const singles = steps.filter((step) => step.brickIds.length === 1).length;
      expect(singles / steps.length, id).toBeLessThan(0.15);
    }
  });

  describe('sections', () => {
    // Columns of 2 x 2 and 1 x 1 bricks close together on a baseplate: objects of their own,
    // joined only through the board.
    const column = (name: string, x: number, partId = '3003') =>
      Array.from({ length: 6 }, (_, level) =>
        brick(`${name}-${level}`, partId, x, 0.5 + 3 * level, 4),
      );
    const board = brick('board', '3867', 0, 0, 0);
    const pair: Assembly = {
      name: 'Pair',
      bricks: [board, ...column('left', 4), ...column('right', 7, '3005')],
    };
    const sectionOf = (steps: ReturnType<typeof planInstructionSteps>, id: string) =>
      steps.find((step) => step.brickIds.includes(id))?.section?.id;

    it('finishes one object before starting the next', () => {
      expect(validateAssembly(pair)).toEqual([]);
      const steps = planInstructionSteps(pair, { maxPiecesPerStep: 2 });
      // The board is ground, not an object.
      expect(steps[0]).toMatchObject({ brickIds: ['board'] });
      expect(steps[0].section).toBeUndefined();
      // Three steps of two finish one column, before the other is touched.
      expect(steps.slice(1).map((step) => step.section)).toEqual([
        ...Array(3).fill({ id: 0, pieceCount: 6 }),
        ...Array(3).fill({ id: 1, pieceCount: 6 }),
      ]);
      const first = steps[1].brickIds[0].split('-')[0];
      expect(
        steps.slice(1, 4).every((step) => step.brickIds.every((id) => id.startsWith(first))),
      ).toBe(true);
      expect(sectionOf(steps, 'left-0')).not.toBe(sectionOf(steps, 'right-0'));
    });

    it('lays the ground an object waits on without leaving it', () => {
      // The right column stands on a plate laid on the board, which only comes due once the
      // column is started.
      const raised: Assembly = {
        ...pair,
        bricks: [
          ...pair.bricks.filter((entry) => !entry.id.startsWith('right')),
          brick('pad', '3022', 7, 0.5, 4),
          ...column('right', 7).map((entry) => ({ ...entry, y: entry.y + 1 })),
        ],
      };
      expect(validateAssembly(raised)).toEqual([]);
      const steps = planInstructionSteps(raised, { maxPiecesPerStep: 2 });
      const sections = steps.flatMap((step) => (step.section ? [step.section.id] : []));
      expect(sections).toEqual(sections.toSorted());
      expect(steps.findIndex((step) => step.brickIds.includes('pad'))).toBeLessThan(
        steps.findIndex((step) => step.brickIds.includes('right-0')),
      );
    });

    it('builds identical objects side by side, one copy in the callout', () => {
      const twins: Assembly = {
        name: 'Twins',
        bricks: [board, ...column('left', 4), ...column('right', 8)],
      };
      expect(validateAssembly(twins)).toEqual([]);
      const steps = planInstructionSteps(twins, { maxPiecesPerStep: 2 });
      expect(steps.slice(1).map((step) => step.section)).toEqual(
        Array(3).fill({ id: 0, pieceCount: 6, copies: 2 }),
      );
      // One copy's pieces, then the other's in the same order; the callout counts one copy.
      const [first, second] = steps[1].brickIds[0].startsWith('left')
        ? ['left', 'right']
        : ['right', 'left'];
      expect(steps[1].brickIds).toEqual([`${first}-0`, `${first}-1`, `${second}-0`, `${second}-1`]);
      expect(steps[1].parts).toEqual([{ partId: '3003', color: 4, quantity: 2 }]);
    });

    it('builds the same object in other colours side by side, every colour in the callout', () => {
      const recolored = column('right', 8).map((entry) => ({ ...entry, color: 1 }));
      const beds: Assembly = { name: 'Beds', bricks: [board, ...column('left', 4), ...recolored] };
      const steps = planInstructionSteps(beds, { maxPiecesPerStep: 2 });
      // Both copies show, so a step of two pieces takes one from each.
      expect(steps.slice(1).map((step) => step.section)).toEqual(
        Array(6).fill({ id: 0, pieceCount: 6, copies: 2, colorsVary: true }),
      );
      expect(steps[1].parts.map(({ color }) => color).toSorted()).toEqual([1, 4]);
    });

    it.each(SMALL_EXAMPLES.map((example) => example.id))(
      'finishes each object of %s before the next',
      (id) => {
        const steps = planInstructionSteps(createExampleAssembly(id));
        const sections = steps.flatMap((step) => (step.section ? [step.section.id] : []));
        // Numbered as they start, and never returned to once another has begun.
        expect(sections.filter((section, index) => section !== sections[index - 1])).toEqual(
          [...new Set(sections)].map((_, index) => index),
        );
      },
    );
  });

  it('refuses invalid assemblies and limits', () => {
    expect(() =>
      planInstructionSteps({ name: 'Floating', bricks: [brick('a', '3003', 0, 3, 0)] }),
    ).toThrow('valid assembly');
    expect(() =>
      planInstructionSteps({ name: 'Empty', bricks: [] }, { maxPiecesPerStep: 0 }),
    ).toThrow('positive whole numbers');
  });
});

describe('assessInstructionSteps', () => {
  // A 1 x 8 arm reaching out past the 2 x 2 post it sits on, and two 1 x 2 bricks on its near
  // end that bring the center of mass back over the post.
  const post = brick('post', '3003', 4, 0, 0);
  const arm = { ...brick('arm', '3008', 3, 3, 0), rotation: 90 as const };
  const weights = [6, 9].map((y, index) => ({
    ...brick(`weight-${index}`, '3004', 3, y, 0),
    rotation: 90 as const,
  }));
  const seesaw: Assembly = { name: 'Seesaw', bricks: [post, arm, ...weights] };
  const options = { estimateMissingMasses: true };
  const step = (number: number, brickIds: string[]) => ({ number, brickIds, parts: [] });

  it('finds the step that tips before its counterweight goes on', () => {
    expect(validateAssembly(seesaw)).toEqual([]);
    expect(
      assessInstructionSteps(
        seesaw,
        [step(1, ['post']), step(2, ['arm']), step(3, ['weight-0', 'weight-1'])],
        options,
      ).map(({ status }) => status),
    ).toEqual(['stands', 'tips', 'stands']);
  });

  it('names the joints that pull apart part-way through', () => {
    // The same arm on a baseplate cannot tip, but held by the post's studs alone a heavy one
    // pulls them apart until the counterweight is on.
    const plate = brick('plate', '3867', 0, 0, 0);
    // A baseplate is half a plate thick.
    const raise = (piece: Brick) => ({ ...piece, y: piece.y + 0.5 });
    const build: Assembly = {
      name: 'Heavy seesaw',
      bricks: [plate, raise(post), raise(arm), ...weights.map(raise)],
    };
    expect(validateAssembly(build)).toEqual([]);
    const data = {
      version: 1 as const,
      parts: Object.fromEntries(
        ['3867', '3003', '3008', '3004'].map((partId) => [
          partId,
          {
            massGrams: partId === '3008' || partId === '3004' ? 400 : 1,
            kind: 'measured' as const,
            source: 'Synthetic test fixture, not real part data.',
          },
        ]),
      ),
    };
    const result = assessInstructionSteps(
      build,
      [step(1, ['plate', 'post']), step(2, ['arm']), step(3, ['weight-0', 'weight-1'])],
      { data },
    );
    expect(result.map(({ status }) => status)).toEqual(['stands', 'pulls-apart', 'stands']);
    expect(result[1].overloadedJoints).toContain('post>arm');
  });

  it('lets the planner keep a counterweight with what it balances', () => {
    const steps = planInstructionSteps(seesaw);
    expect(assessInstructionSteps(seesaw, steps, options).every((s) => s.status === 'stands')).toBe(
      true,
    );
  });

  it('refuses a step that places a piece the build does not have', () => {
    expect(() => assessInstructionSteps(seesaw, [step(1, ['ghost'])], options)).toThrow(
      'Step 1 places ghost',
    );
  });
});
