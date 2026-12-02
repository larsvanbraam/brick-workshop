/**
 * The build's pieces as a shopping list, and the files the LEGO part shops import: a BrickLink
 * wanted list (XML) and a Rebrickable parts list (CSV, in LDraw numbering).
 */
import { BRICKLINK_COLORS } from './bricklink-colors.ts';
import { COLORS, getPart } from './core.ts';
import type { Assembly } from './core.ts';
import { DEFAULT_PART_COLOR_EVIDENCE } from './part-color-evidence.ts';
import { getPartColorStatus } from './part-colors.ts';
import type { PartColorEvidence } from './part-colors.ts';

export interface ShoppingLine {
  /** The LDraw part to buy: the built part's ID without a pose suffix such as `-f1`. */
  partId: string;
  name: string;
  /** LDraw colour ID. */
  color: number;
  colorName: string;
  quantity: number;
  /** The BrickLink catalogue number: the reviewed Rebrickable ID when there is one, else the LDraw ID. */
  bricklinkPartId: string;
  /** BrickLink colour ID, or null when the colour has no BrickLink match. */
  bricklinkColor: number | null;
  /** The part number was reviewed against a shop catalogue rather than taken from LDraw as is. */
  partMatched: boolean;
  /** The part is recorded as made in this colour; false means unknown, not impossible. */
  madeInColor: boolean;
}

/** A pose of one physical part, such as a track switch set straight or turned (`75541-f1`). */
const POSE_SUFFIX = /-f\d+$/;

/** Groups the build's pieces by part and colour, with the IDs the shops use, biggest lots first. */
export function getShoppingList(
  assembly: Assembly,
  evidence: PartColorEvidence = DEFAULT_PART_COLOR_EVIDENCE,
): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine>();
  for (const brick of assembly.bricks) {
    const partId = brick.partId.replace(POSE_SUFFIX, '');
    const key = `${partId}:${brick.color}`;
    const line = lines.get(key);
    if (line) {
      line.quantity += 1;
      continue;
    }
    const reviewed = evidence.mappings.parts[partId];
    lines.set(key, {
      partId,
      name: getPart(brick.partId).name,
      color: brick.color,
      colorName: COLORS.find((entry) => entry.id === brick.color)?.name ?? `Colour ${brick.color}`,
      quantity: 1,
      bricklinkPartId: reviewed ?? partId,
      bricklinkColor: BRICKLINK_COLORS.get(brick.color) ?? null,
      partMatched: reviewed !== undefined,
      madeInColor: getPartColorStatus(partId, brick.color, evidence).manufactured === 'observed',
    });
  }
  return [...lines.values()].sort(
    (first, second) =>
      second.quantity - first.quantity ||
      first.partId.localeCompare(second.partId) ||
      first.color - second.color,
  );
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A BrickLink wanted list for its XML upload (Want → Upload). Lines whose colour has no BrickLink
 * match are left out, since a part without a colour would match any colour; BrickLink also
 * refuses an XML declaration, so there is none.
 */
export function toBrickLinkWantedList(
  lines: readonly ShoppingLine[],
  options: { condition?: 'N' | 'U' } = {},
): string {
  const items = lines
    .filter((line) => line.bricklinkColor !== null)
    .map((line) =>
      [
        '  <ITEM>',
        '    <ITEMTYPE>P</ITEMTYPE>',
        `    <ITEMID>${escapeXml(line.bricklinkPartId)}</ITEMID>`,
        `    <COLOR>${line.bricklinkColor}</COLOR>`,
        `    <MINQTY>${line.quantity}</MINQTY>`,
        ...(options.condition ? [`    <CONDITION>${options.condition}</CONDITION>`] : []),
        '  </ITEM>',
      ].join('\n'),
    );
  return `<INVENTORY>\n${items.join('\n')}\n</INVENTORY>\n`;
}

/**
 * A Rebrickable parts list in LDraw numbering: choose LDraw as the file's numbering when
 * importing, and Rebrickable translates every part and colour itself.
 */
export function toRebrickableCsv(lines: readonly ShoppingLine[]): string {
  const rows = lines.map((line) => `${line.partId},${line.color},${line.quantity}`);
  return `Part,Color,Quantity\n${rows.join('\n')}\n`;
}
