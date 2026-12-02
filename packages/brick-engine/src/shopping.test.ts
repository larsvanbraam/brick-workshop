import { describe, expect, it } from 'vite-plus/test';
import {
  BRICKLINK_COLORS,
  COLORS,
  createDemoAssembly,
  getShoppingList,
  toBrickLinkWantedList,
  toPartsLDraw,
  toRebrickableCsv,
} from './index.ts';
import type { Assembly, Brick } from './index.ts';

const brick = (id: string, partId: string, color: number): Brick => ({
  id,
  partId,
  color,
  x: 0,
  y: 0,
  z: 0,
  rotation: 0,
});

const assembly: Assembly = {
  name: 'Shop test',
  bricks: [
    brick('a', '3001', 4),
    brick('b', '3001', 4),
    brick('c', '3001', 71),
    brick('d', '3023b', 15),
    brick('e', '75541-f1', 0),
    brick('f', '75541-f2', 0),
    brick('g', 'u66', 65),
    brick('h', '3070b', 15),
    brick('i', '6141', 15),
    brick('j', '3062b', 15),
  ],
};

describe('shopping list', () => {
  const lines = getShoppingList(assembly);

  it('groups pieces by part and colour, biggest lots first', () => {
    expect(lines.map((line) => [line.partId, line.color, line.quantity])).toEqual([
      ['3001', 4, 2],
      ['75541', 0, 2],
      ['3001', 71, 1],
      ['3023b', 15, 1],
      ['3062b', 15, 1],
      ['3070b', 15, 1],
      ['6141', 15, 1],
      ['u66', 65, 1],
    ]);
    expect(lines.reduce((sum, line) => sum + line.quantity, 0)).toBe(assembly.bricks.length);
  });

  it('merges the poses of one physical part', () => {
    expect(lines.find((line) => line.partId === '75541')).toMatchObject({
      quantity: 2,
      bricklinkPartId: '75541',
      partMatched: false,
    });
  });

  it('uses the reviewed catalogue number when there is one, else the LDraw number', () => {
    expect(lines.find((line) => line.partId === '3023b')).toMatchObject({
      bricklinkPartId: '3023',
      partMatched: true,
    });
    expect(lines.find((line) => line.partId === '3070b')?.bricklinkPartId).toBe('3070');
    expect(lines.find((line) => line.partId === '6141')?.bricklinkPartId).toBe('4073');
    expect(lines.find((line) => line.partId === 'u66')).toMatchObject({
      bricklinkPartId: 'u66',
      partMatched: false,
    });
  });

  it('maps colours to BrickLink numbering, and flags those without a match', () => {
    const color = (partId: string, ldraw: number) =>
      lines.find((line) => line.partId === partId && line.color === ldraw)?.bricklinkColor;
    expect(color('3001', 4)).toBe(5); // Red
    expect(color('3001', 71)).toBe(86); // Light Bluish Gray
    expect(color('3023b', 15)).toBe(1); // White
    expect(color('u66', 65)).toBeNull(); // Rubber Yellow
  });

  it('knows which pieces are recorded as made in their colour', () => {
    expect(lines.find((line) => line.partId === '3001' && line.color === 4)?.madeInColor).toBe(
      true,
    );
  });

  it('maps only colours the LDraw catalogue has, to distinct BrickLink colours', () => {
    for (const ldraw of BRICKLINK_COLORS.keys())
      expect(COLORS.some((color) => color.id === ldraw)).toBe(true);
    expect(new Set(BRICKLINK_COLORS.values()).size).toBe(BRICKLINK_COLORS.size);
  });

  it('writes a BrickLink wanted list without the lines it cannot colour', () => {
    const xml = toBrickLinkWantedList(lines, { condition: 'N' });
    expect(xml.startsWith('<INVENTORY>')).toBe(true);
    expect(xml).not.toContain('<?xml');
    expect(xml.match(/<ITEM>/g)).toHaveLength(7);
    expect(xml).toContain(
      [
        '  <ITEM>',
        '    <ITEMTYPE>P</ITEMTYPE>',
        '    <ITEMID>3001</ITEMID>',
        '    <COLOR>5</COLOR>',
        '    <MINQTY>2</MINQTY>',
        '    <CONDITION>N</CONDITION>',
        '  </ITEM>',
      ].join('\n'),
    );
    expect(xml).not.toContain('u66');
  });

  it('writes a Rebrickable CSV in LDraw numbering', () => {
    expect(toRebrickableCsv(lines)).toBe(
      'Part,Color,Quantity\n3001,4,2\n75541,0,2\n3001,71,1\n3023b,15,1\n3062b,15,1\n3070b,15,1\n6141,15,1\nu66,65,1\n',
    );
  });

  it('writes a parts-only LDraw file, a line per piece in LDraw numbering', () => {
    const ldr = toPartsLDraw(lines, 'Shop test').split('\n');
    expect(ldr[0]).toBe('0 Shop test');
    const pieces = ldr.filter((line) => line.startsWith('1 '));
    expect(pieces).toHaveLength(assembly.bricks.length);
    expect(pieces.filter((line) => line === '1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat')).toHaveLength(
      2,
    );
    expect(pieces).toContain('1 0 0 0 0 1 0 0 0 1 0 0 0 1 75541.dat');
    // BrickLink translates these LDraw numbers itself, but not 3062b.
    expect(pieces).toContain('1 15 0 0 0 1 0 0 0 1 0 0 0 1 3070b.dat');
    expect(pieces).toContain('1 15 0 0 0 1 0 0 0 1 0 0 0 1 6141.dat');
    expect(pieces).toContain('1 15 0 0 0 1 0 0 0 1 0 0 0 1 3062.dat');
  });

  it('covers every colour of the demo build', () => {
    const demo = getShoppingList(createDemoAssembly());
    expect(demo.filter((line) => line.bricklinkColor === null)).toEqual([]);
  });
});
