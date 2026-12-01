import { describe, expect, it } from 'vite-plus/test';
import {
  applyPatch,
  previewPatch,
  evaluateAssemblyPolicy,
  importAssembly,
  removeBrick,
  MAX_BUILD_AREA,
  MAX_PIECES,
} from './index';
import { DEFAULT_PART_COLOR_EVIDENCE } from './index.ts';

import { empty, base } from './test-fixtures.ts';

describe('atomic assembly edits', () => {
  it('imports raw or exported assemblies without trusting exported host policies', () => {
    const source = {
      version: 1,
      assembly: { ...empty, bricks: [base] },
      physicalPolicy: { rejectInfeasible: false },
      buildability: { certified: true },
    };
    const assembly = importAssembly(source);
    expect(assembly).toEqual({ ...empty, bricks: [base] });
    assembly.bricks[0].x = 4;
    expect(source.assembly.bricks[0].x).toBe(0);
    expect(importAssembly(empty)).toEqual(empty);
    for (const value of [
      null,
      { ...empty, bricks: [base, base] },
      { ...empty, bricks: [{ ...base, x: 0.25 }] },
      { ...empty, bricks: [{ ...base, partId: 'unknown' }] },
      { ...empty, buildArea: MAX_BUILD_AREA + 1 },
      { version: 2, assembly: empty },
      { ...empty, physicalPolicy: {} },
      { ...empty, bricks: Array(MAX_PIECES + 1).fill(base) },
    ])
      expect(() => importAssembly(value)).toThrow();
  });

  it('moves and recolors multiple pieces against final geometry, not temporary overlaps', () => {
    const second = { ...base, id: 'second', x: 4 };
    const assembly = { ...empty, bricks: [base, second] };
    const result = applyPatch(assembly, {
      operations: [
        { type: 'update', id: base.id, changes: { x: 4, color: 14 } },
        { type: 'update', id: second.id, changes: { x: 0 } },
      ],
    });
    expect(result).toMatchObject({ ok: true, revision: 1 });
    if (!result.ok) throw new Error('Patch rejected');
    expect(result.assembly.bricks).toMatchObject([
      { id: base.id, x: 4, color: 14 },
      { id: second.id, x: 0 },
    ]);
    expect(assembly.bricks).toMatchObject([{ x: 0, color: 4 }, { x: 4 }]);
    expect(result.assessment.constructionSequence).toBe('not-validated');
  });

  it('counts final inventory usage and does not infer zero stock from missing entries', () => {
    const assembly = { ...empty, bricks: [base] };
    const policy = {
      requireInventory: true,
      inventory: [{ partId: base.partId, color: 4, quantity: 1 }],
    };
    const result = applyPatch(
      assembly,
      {
        operations: [
          { type: 'remove', id: base.id },
          { type: 'add', brick: { ...base, id: 'replacement', x: 4 } },
        ],
      },
      { policy },
    );
    expect(result).toMatchObject({
      ok: true,
      assessment: {
        inventory: [{ required: 1, available: 1, status: 'within-declared-inventory' }],
      },
    });
    expect(evaluateAssemblyPolicy(assembly, { inventory: [] })).toMatchObject({
      allowed: true,
      inventory: [{ available: null, status: 'unknown' }],
    });
  });

  it('bounds patch operations and rejects nonfinite or unsupported coordinates', () => {
    expect(
      previewPatch(empty, {
        operations: Array.from({ length: 101 }, (_, index) => ({
          type: 'add' as const,
          brick: { ...base, id: `piece-${index}` },
        })),
      }),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(
      previewPatch(empty, { operations: [{ type: 'add', brick: { ...base, x: NaN } }] }),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(
      previewPatch(empty, { operations: [{ type: 'add', brick: { ...base, x: 0.25 } }] }),
    ).toMatchObject({ ok: false, error: { code: 'geometry_rejected' } });
    expect(
      previewPatch(
        empty,
        { operations: [{ type: 'add', brick: base }] },
        { revision: Number.MAX_SAFE_INTEGER },
      ),
    ).toMatchObject({ ok: false, error: { code: 'invalid_revision' } });
    expect(evaluateAssemblyPolicy(empty, null as never).allowed).toBe(false);
  });

  it('replaces a support atomically without claiming a valid construction sequence', () => {
    const upper = { ...base, id: 'upper', partId: '3005', y: 3 };
    const assembly = { ...empty, bricks: [base, upper] };
    expect(removeBrick(assembly, base.id).ok).toBe(false);
    const patch = {
      expectedRevision: 4,
      operations: [
        { type: 'remove' as const, id: base.id },
        { type: 'add' as const, brick: { ...base, id: 'replacement' } },
      ],
    };
    const before = structuredClone(assembly);
    const preview = previewPatch(assembly, patch, { revision: 4 });
    expect(preview).toMatchObject({
      ok: true,
      revision: 4,
      assessment: { constructionSequence: 'not-validated', buildability: { certified: false } },
    });
    const applied = applyPatch(assembly, patch, { revision: 4 });
    expect(applied).toMatchObject({ ok: true, revision: 5 });
    expect(assembly).toEqual(before);
    if (!applied.ok) throw new Error('Patch rejected');
    applied.assembly.bricks[0].color = 14;
    expect(upper.color).toBe(4);
    expect(patch.operations[1]).toMatchObject({ brick: { color: 4 } });
    expect(previewPatch(assembly, patch, { revision: 5 })).toMatchObject({
      ok: false,
      revision: 5,
      error: { code: 'revision_conflict' },
    });
  });

  it('rejects collisions, duplicate targets, malformed updates and partial edits without mutation', () => {
    const assembly = { ...empty, bricks: [base] };
    const before = structuredClone(assembly);
    expect(
      applyPatch(assembly, {
        operations: [
          { type: 'update', id: base.id, changes: { color: 14 } },
          { type: 'add', brick: { ...base, id: 'overlap' } },
        ],
      }),
    ).toMatchObject({ ok: false, revision: 0, error: { code: 'geometry_rejected' } });
    expect(
      applyPatch(assembly, {
        operations: [
          { type: 'remove', id: base.id },
          { type: 'update', id: base.id, changes: { color: 14 } },
        ],
      }),
    ).toMatchObject({ ok: false, error: { code: 'duplicate_target' } });
    expect(
      previewPatch(assembly, {
        operations: [{ type: 'update', id: base.id, changes: { id: 'changed' } }],
      } as never),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(previewPatch(assembly, { operations: [] })).toMatchObject({
      ok: false,
      error: { code: 'invalid_patch' },
    });
    expect(
      previewPatch(assembly, { operations: [{ type: 'remove', id: 'missing' }] }),
    ).toMatchObject({ ok: false, error: { code: 'piece_not_found' } });
    expect(assembly).toEqual(before);
  });

  it('shares manufacturing, declared inventory and physical rejection policies', () => {
    const assembly = { ...empty, bricks: [base] };
    expect(evaluateAssemblyPolicy(assembly, { requireObservedColors: true })).toMatchObject({
      allowed: false,
      issues: [expect.objectContaining({ code: 'unverified_color' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        requireObservedColors: true,
        evidence: DEFAULT_PART_COLOR_EVIDENCE,
      }),
    ).toMatchObject({ allowed: true });
    expect(evaluateAssemblyPolicy(assembly, { requireInventory: true })).toMatchObject({
      allowed: false,
      issues: [expect.objectContaining({ code: 'inventory_unknown' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        inventory: [{ partId: base.partId, color: base.color, quantity: 0 }],
      }),
    ).toMatchObject({
      allowed: false,
      inventory: [expect.objectContaining({ status: 'exceeds-declared-inventory' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        requireInventory: true,
        inventory: [{ partId: base.partId, color: base.color, quantity: 1 }],
      }),
    ).toMatchObject({ allowed: true });
    const tipping = {
      ...empty,
      bricks: [
        { ...base, partId: '3003' },
        { ...base, id: 'arm', partId: '3009', y: 3 },
      ],
    };
    expect(evaluateAssemblyPolicy(tipping)).toMatchObject({
      allowed: false,
      physical: { status: 'infeasible' },
    });
    expect(evaluateAssemblyPolicy(tipping, { rejectInfeasible: false })).toMatchObject({
      allowed: true,
      physical: { status: 'infeasible' },
      buildability: { certified: false },
    });
  });

  it('rechecks current policy on apply and fails closed on invalid host data', () => {
    const patch = { operations: [{ type: 'add' as const, brick: base }] };
    expect(previewPatch(empty, patch).ok).toBe(true);
    expect(applyPatch(empty, patch, { policy: { requireInventory: true } })).toMatchObject({
      ok: false,
      error: { code: 'inventory_unknown' },
    });
    expect(
      evaluateAssemblyPolicy(empty, { physical: { data: { version: 2 } } } as never),
    ).toMatchObject({
      allowed: false,
      physical: null,
      issues: [expect.objectContaining({ code: 'invalid_policy' })],
    });
    expect(
      evaluateAssemblyPolicy(empty, { physical: { estimateMissingMasses: 'yes' } } as never),
    ).toMatchObject({ allowed: false });
    expect(evaluateAssemblyPolicy(empty, { evidence: {} } as never)).toMatchObject({
      allowed: false,
    });
    expect(
      evaluateAssemblyPolicy(empty, {
        inventory: [
          { partId: '3001', color: 4, quantity: 1 },
          { partId: '3001', color: 4, quantity: 2 },
        ],
      }),
    ).toMatchObject({ allowed: false });
    expect(
      previewPatch(
        { ...empty, bricks: [base, base] },
        { operations: [{ type: 'remove', id: base.id }] },
      ),
    ).toMatchObject({ ok: false, error: { code: 'geometry_rejected' } });
  });
});
