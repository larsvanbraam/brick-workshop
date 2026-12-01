import { describe, expect, it } from 'vite-plus/test';
import { PARTS, exportLDraw, getBillOfMaterials, placeBrick, validateAssembly } from './index';
import { parseLDrawColors } from './colors.ts';
import { getPartColorStatus, importPartColorEvidence } from './part-colors.ts';
import { COLORS, DEFAULT_PART_COLOR_EVIDENCE } from './index.ts';

import { base } from './test-fixtures.ts';

describe('part/color inventory evidence', () => {
  const input = {
    version: 1,
    source: {
      provider: 'rebrickable',
      url: 'https://cdn.rebrickable.com/media/downloads/inventory_parts.csv.gz',
      retrievedAt: '2026-07-31T00:00:00Z',
      mappingNote: 'Synthetic test mappings, not production catalog data.',
    },
    mappings: { parts: { '3023b': '3023' }, colors: { '4': 999 } },
    observations: [{ partId: '3023', colorId: 999, inventoryId: 123 }],
  };
  it('requires explicit part and color mappings rather than assuming matching IDs', () => {
    const evidence = importPartColorEvidence(input);
    expect(getPartColorStatus('3023b', 4, evidence)).toMatchObject({
      rendering: 'recognized',
      manufactured: 'observed',
      stock: 'unknown',
      rebrickablePartId: '3023',
      rebrickableColorId: 999,
      inventoryId: 123,
    });
    expect(getPartColorStatus('3023b', 36, evidence)).toMatchObject({
      manufactured: 'unknown',
      reason: 'unmapped-color',
    });
    expect(getPartColorStatus('3001', 4, evidence)).toMatchObject({
      manufactured: 'unknown',
      reason: 'unmapped-part',
    });
  });
  it('does not treat recognized colors or absence of observations as manufacturing or stock proof', () => {
    expect(getPartColorStatus('3001', 36)).toMatchObject({
      rendering: 'recognized',
      manufactured: 'unknown',
      stock: 'unknown',
      reason: 'no-data',
    });
    expect(
      getPartColorStatus('3023b', 4, importPartColorEvidence({ ...input, observations: [] })),
    ).toMatchObject({ manufactured: 'unknown', reason: 'not-observed' });
    expect(getPartColorStatus('3001', 999999)).toMatchObject({
      rendering: 'unknown',
      manufactured: 'unknown',
    });
  });
  it('validates provenance, reserved color IDs, observations, and ambiguous mappings', () => {
    expect(() => importPartColorEvidence({ ...input, version: 2 })).toThrow('version');
    expect(() =>
      importPartColorEvidence({
        ...input,
        source: { ...input.source, url: 'https://example.com/data' },
      }),
    ).toThrow('Rebrickable');
    expect(() =>
      importPartColorEvidence({
        ...input,
        source: { ...input.source, url: 'https://rebrickable.com/api/?key=secret' },
      }),
    ).toThrow('credentials');
    expect(() =>
      importPartColorEvidence({ ...input, mappings: { ...input.mappings, colors: { '16': 999 } } }),
    ).toThrow('color mapping');
    expect(() =>
      importPartColorEvidence({
        ...input,
        mappings: { ...input.mappings, colors: { '4': 999, '36': 999 } },
      }),
    ).toThrow('ambiguous');
    expect(() =>
      importPartColorEvidence({
        ...input,
        observations: [{ partId: '3023', colorId: 999, inventoryId: 0 }],
      }),
    ).toThrow('inventory ID');
  });
  it('deduplicates observations and freezes copied input data', () => {
    const evidence = importPartColorEvidence({
      ...input,
      observations: [...input.observations, ...input.observations],
    });
    expect(evidence.observations).toHaveLength(1);
    expect(Object.isFrozen(evidence.mappings.colors)).toBe(true);
    expect(Object.isFrozen(evidence.observations[0])).toBe(true);
    expect(evidence.mappings.colors).not.toBe(input.mappings.colors);
  });
});

describe('LDraw color definitions', () => {
  it('accepts all official colors in placement, BOM, and LDraw export but rejects contextual IDs', () => {
    for (const color of COLORS) {
      const brick = { ...base, color: color.id };
      const assembly = { name: 'Color check', bricks: [brick] };
      expect(placeBrick({ name: 'Color check', bricks: [] }, brick).ok).toBe(true);
      expect(validateAssembly(assembly)).toEqual([]);
      expect(getBillOfMaterials(assembly)[0].color).toBe(color.id);
      expect(exportLDraw(assembly)).toContain(`1 ${color.id} `);
    }
    for (const color of [16, 24, 999999])
      expect(placeBrick({ name: 'Contextual color', bricks: [] }, { ...base, color }).ok).toBe(
        false,
      );
    expect(DEFAULT_PART_COLOR_EVIDENCE.observations).toHaveLength(4136);
    expect(Object.keys(DEFAULT_PART_COLOR_EVIDENCE.mappings.parts)).toHaveLength(178);
    for (const part of PARTS)
      for (const color of [0, 1, 2, 4, 14, 15])
        expect(getPartColorStatus(part.id, color, DEFAULT_PART_COLOR_EVIDENCE).manufactured).toBe(
          DEFAULT_PART_COLOR_EVIDENCE.observations.some(
            (observation) =>
              observation.partId === DEFAULT_PART_COLOR_EVIDENCE.mappings.parts[part.id] &&
              observation.colorId === DEFAULT_PART_COLOR_EVIDENCE.mappings.colors[String(color)],
          )
            ? 'observed'
            : 'unknown',
        );
  });
  it('preserves color IDs, transparency, edges, finishes, and luminance', () => {
    const colors = parseLDrawColors(
      '0 !COLOUR Red CODE 4 VALUE #B40000 EDGE #333333\n0 !COLOUR Trans_Red CODE 36 VALUE #C91A09 EDGE #660D05 ALPHA 128\n0 !COLOUR Chrome_Blue CODE 61 VALUE #123456 EDGE 4 CHROME LUMINANCE 12',
    );
    expect(colors[0]).toEqual({
      id: 4,
      name: 'Red',
      hex: '#b40000',
      edge: '#333333',
      alpha: 255,
      luminance: 0,
      finish: 'solid',
    });
    expect(colors[1]).toMatchObject({ id: 36, name: 'Trans Red', alpha: 128 });
    expect(colors[2]).toMatchObject({ id: 61, edge: 4, finish: 'chrome', luminance: 12 });
  });
  it('excludes contextual codes and preserves detailed material definitions', () => {
    const colors = parseLDrawColors(
      '0 !COLOUR Main CODE 16 VALUE #FFFFFF EDGE #333333\n0 !COLOUR Edge CODE 24 VALUE #333333 EDGE #333333\n0 !COLOUR Glitter CODE 114 VALUE #123456 EDGE #333333 ALPHA 128 MATERIAL GLITTER VALUE #FFFFFF FRACTION 0.17 VFRACTION 0.2 SIZE 1',
    );
    expect(colors).toHaveLength(1);
    expect(colors[0]).toMatchObject({
      id: 114,
      finish: 'glitter',
      material: 'GLITTER VALUE #FFFFFF FRACTION 0.17 VFRACTION 0.2 SIZE 1',
    });
    expect(
      parseLDrawColors(
        '0 !COLOUR Cloth CODE 20000 VALUE #123456 EDGE #333333 MATERIAL FABRIC CANVAS',
      )[0],
    ).toMatchObject({ finish: 'fabric', material: 'FABRIC CANVAS' });
  });
  it('rejects malformed definitions and duplicate IDs', () => {
    expect(() =>
      parseLDrawColors('0 !COLOUR Broken CODE 4 VALUE #B40000 EDGE #333333 ALPHA 300'),
    ).toThrow('Invalid color');
    expect(() =>
      parseLDrawColors(
        '0 !COLOUR Red CODE 4 VALUE #B40000 EDGE #333333\n0 !COLOUR Other CODE 4 VALUE #000000 EDGE #333333',
      ),
    ).toThrow('Duplicate color');
  });
});
