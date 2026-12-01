/** Small helpers the workshop's shell and its panels share. */
import { memo } from 'react';
import { COLORS, assessPhysicalFeasibility, getPart, isRuntimePart } from '@brick-workshop/engine';
import type { Assembly, Part, PatchResult } from '@brick-workshop/engine';
import { ColorPicker } from './ColorPicker';

/** Everyday colors shown up front; the full LDraw catalogue sits behind "More colors". */
export const QUICK_COLORS = [15, 0, 71, 72, 4, 25, 14, 2, 1, 70, 19, 28].filter((id) =>
  COLORS.some((entry) => entry.id === id),
);
export const StableColorPicker = memo(ColorPicker);
export const colorName = (id: number) => COLORS.find((entry) => entry.id === id)?.name;

export function download(contents: string | Blob, name: string, type: string) {
  const url = URL.createObjectURL(
    contents instanceof Blob ? contents : new Blob([contents], { type }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** How long the pointer rests on a spot before the ghost's physical check runs. */
export const PREVIEW_REST_MS = 120;
/** What the Details panel shows before the first physical check of a session returns. */
export const UNCHECKED = assessPhysicalFeasibility({ name: '', bricks: [] });

/** The library parts an assembly uses, which the physics worker must register too. */
export function runtimePartsOf(assembly: Assembly): Part[] {
  const ids = new Set(assembly.bricks.map((brick) => brick.partId).filter(isRuntimePart));
  return [...ids].map(getPart);
}

export function refusal(result: Extract<PatchResult, { ok: false }>) {
  const code = result.assessment?.geometry[0]?.code;
  if (code === 'collision') return 'That spot is already taken.';
  if (code === 'unsupported') return 'Nothing underneath to hold it.';
  if (code === 'invalid') return 'It would stick out past the edge of the board.';
  if (result.error.code === 'physical_rejected')
    return result.assessment?.physical?.connectionStrength === 'exceeds-supplied-limit'
      ? 'Too much would hang off its studs: they would pull apart.'
      : 'It would tip over: its weight falls outside what it stands on.';
  return result.error.message;
}

export function readSetting<T extends string>(key: string, values: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return values.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}
export function writeSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Settings then last for this session only.
  }
}

export function isTyping(target: EventTarget | null) {
  return (
    typeof HTMLElement !== 'undefined' &&
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}
