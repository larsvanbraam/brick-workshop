import { describe, expect, it } from 'vite-plus/test';
import {
  getEngineCapabilities,
  getPartCapabilities,
  getConnectionSites,
  getPart,
  explainConnection,
  findPlacementCandidates,
  placeBrick,
  MAX_HIGHS_PHYSICS_CONTACT_VARIABLES,
  MAX_HIGHS_PHYSICS_PIECES,
} from './index';
import type { Brick } from './index';

import { empty, base } from './test-fixtures.ts';

describe('connection-aware placement planning', () => {
  it('reports engine-owned insert rules and honest physics coverage', () => {
    expect(getPartCapabilities('60602')).toMatchObject({
      matchingInsertFrameId: '60593',
      contactPhysics: 'connection-cell-model',
    });
    const capabilities = getEngineCapabilities({
      ...empty,
      bricks: [{ ...base, partId: '3942c' }],
    });
    expect(capabilities.staticGravity).toEqual({
      maxPieces: MAX_HIGHS_PHYSICS_PIECES,
      maxContactVariables: MAX_HIGHS_PHYSICS_CONTACT_VARIABLES,
      withinPieceLimit: true,
      unsupportedPartIds: [],
      approximatedContactPartIds: ['3942c'],
      unknownConnectorPartIds: [],
      certification: 'not-certified',
    });
    expect(capabilities.placementSearch.inserts).toBe('not-enumerated');
    const part = getPartCapabilities('3001');
    part.connections.topStuds = [];
    expect(getPart('3001').connections.topStuds).toHaveLength(8);
  });

  it('returns only valid stud-aligned placements without changing the assembly', () => {
    const assembly = { ...empty, bricks: [base] };
    const before = structuredClone(assembly);
    const result = findPlacementCandidates(assembly, { partId: '3005', color: 4 });
    expect(result.candidates.length).toBeGreaterThan(0);
    for (const { brick, connection } of result.candidates) {
      expect(placeBrick(assembly, brick).ok).toBe(true);
      expect(brick.y).toBe(3);
      expect(connection.studSupports).toEqual([
        { brickId: 'base', sites: getConnectionSites(brick, 'bottom') },
      ]);
      expect(connection.strength).toBe('unknown');
    }
    expect(assembly).toEqual(before);
    expect(findPlacementCandidates(assembly, { partId: '3005', color: 4 })).toEqual(result);
  });

  it('does not invent support on tiles and preserves half-stud cone mounts', () => {
    const tile = { ...base, partId: '87079' };
    expect(
      findPlacementCandidates({ ...empty, bricks: [tile] }, { partId: '3005', color: 4 })
        .candidates,
    ).toEqual([]);
    const cone = { ...base, partId: '3942c' };
    const result = findPlacementCandidates(
      { ...empty, bricks: [cone] },
      {
        partId: '6141',
        color: 4,
        rotations: [0],
        supportId: base.id,
      },
    );
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].brick).toMatchObject({ x: 0.5, y: 6, z: 0.5 });
  });

  it('bounds searches and distinguishes truncation from an exhausted search', () => {
    expect(
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxCandidates: 1 }),
    ).toMatchObject({
      checked: 1,
      truncated: true,
      candidates: [expect.anything()],
    });
    expect(
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxChecks: 1 }),
    ).toMatchObject({ checked: 1, truncated: true });
    expect(() =>
      findPlacementCandidates(empty, { partId: '3005', color: 4, supportId: 'missing' }),
    ).toThrow('Support piece not found');
    expect(() =>
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxChecks: 0 }),
    ).toThrow('Invalid placement search');
    expect(() =>
      findPlacementCandidates(
        { ...empty, bricks: [{ ...base, y: 3 }] },
        { partId: '3005', color: 4 },
      ),
    ).toThrow('Resolve assembly geometry');
  });

  it('finds collision-free candidates for rotated supports without reusing existing IDs', () => {
    for (const rotation of [0, 90, 180, 270] as const) {
      const support = { ...base, id: 'candidate', rotation, x: 2, z: 2 };
      const cap = { ...base, id: 'cap', partId: '3005', x: 2, z: 2, y: 3 };
      const assembly = { ...empty, bricks: [support, cap] };
      const result = findPlacementCandidates(assembly, {
        partId: '3023b',
        color: 4,
        supportId: support.id,
      });
      expect(result.candidates.length).toBeGreaterThan(0);
      const positions = result.candidates.map(
        ({ brick }) => `${brick.x}:${brick.y}:${brick.z}:${brick.rotation}`,
      );
      expect(new Set(positions).size).toBe(positions.length);
      for (const { brick } of result.candidates) {
        expect(brick.id).not.toBe(support.id);
        expect(placeBrick(assembly, brick).ok).toBe(true);
      }
    }
  });

  it('explains reviewed insert connections using the validator mapping', () => {
    const support = { ...base, partId: '3001' };
    const frame: Brick = { ...base, id: 'frame', partId: '3579', y: 3, z: 1, rotation: 90 };
    const door: Brick = { ...base, id: 'door', partId: '3193a', y: 3, z: 0.5, rotation: 90 };
    expect(explainConnection({ ...empty, bricks: [support, frame] }, door)).toMatchObject({
      insertFrames: ['frame'],
      issues: [],
    });
  });

  it('explains missing and existing support without treating fit as strength', () => {
    expect(explainConnection(empty, { ...base, y: 3 })).toMatchObject({
      grounded: false,
      studSupports: [],
      issues: [expect.objectContaining({ code: 'unsupported' })],
      strength: 'unknown',
    });
    expect(explainConnection({ ...empty, bricks: [base] }, base)).toMatchObject({
      grounded: true,
      issues: [],
    });
  });
});
